import path from "node:path"
import { describe, expect, it } from "vitest"

import type { ResolvedConfig } from "../config/types"
import type { RouteManifestEntry } from "./route-manifest"

import { resolveConfig } from "../config"
import {
  collectRedirects,
  createBuildOutputAssets,
  generateNetlifyRedirects,
  generateRedirectHtml,
  generateRobots,
  generateSitemap,
  generateVercelRedirects,
  trailingSlashWarning,
} from "./build-outputs"
import { generateVersionsJson } from "./build-versioning"
import { createPageMetadata } from "./page-metadata"
import { createCurrentRouteIdentity } from "./route-identity"

const baseConfig = resolveConfig(
  {
    title: "Docs",
    base: "/docs/",
    siteUrl: "https://example.com",
  },
  "/site"
)

const entries = createEntries(baseConfig)

function createEntries(config: ResolvedConfig): RouteManifestEntry[] {
  return [
    entry(config, {
      anchors: ["overview"],
      content:
        "# Guide\n\nimport Demo from './demo'\n\n[Valid](/guide#overview) [Missing](/missing) [Bad anchor](/guide#nope)\n\n<Tip>\nKeep this text.\n</Tip>\n\nWrap with `<ArdoRoot>` and close via `</ArdoRoot>` in your entry.\n\n```tsx\n<Demo />\nexport const value = true\n```",
      filePath: "/site/app/routes/guide.mdx",
      frontmatter: {
        description: "Guide description",
        redirectFrom: ["/old-guide"],
        title: "Guide",
      },
      lastmod: new Date("2026-01-02T03:04:05.000Z"),
      routePath: "/guide",
      source: "markdown",
    }),
    entry(config, {
      anchors: [],
      content: "",
      filePath: "/site/app/routes/hidden.mdx",
      frontmatter: { sitemap: false },
      lastmod: new Date("2026-01-03T03:04:05.000Z"),
      routePath: "/hidden",
      source: "markdown",
    }),
    entry(config, {
      anchors: [],
      content: "export default function Home() { return <Home /> }",
      filePath: "/site/app/routes/home.tsx",
      frontmatter: {},
      lastmod: new Date("2026-01-04T03:04:05.000Z"),
      routePath: "/",
      source: "tsx",
    }),
  ]
}

function entry(
  config: ResolvedConfig,
  input: Omit<RouteManifestEntry, "identity" | "metadata" | "path" | "publicPath">
): RouteManifestEntry {
  const identity = createCurrentRouteIdentity(input.routePath, config)
  return {
    ...input,
    identity,
    path: identity.routePath,
    publicPath: identity.publicPath,
    metadata: createPageMetadata({
      frontmatter: input.frontmatter,
      identity,
      sourcePath: path.relative(path.join(config.root, "app/routes"), input.filePath),
    }),
    routePath: identity.routePath,
  }
}

describe("build outputs", () => {
  it("excludes TSX path prefixes without excluding similarly named routes", () => {
    const config = resolveConfig(
      {
        title: "Docs",
        base: "/docs/",
        siteUrl: "https://example.com",
        seo: { sitemap: { exclude: ["/kit/"] } },
        versioning: { current: "v3", versions: [{ id: "v3", path: "/v3/" }] },
      },
      "/site"
    )
    const routes = ["/kit", "/kit/buttons", "/kitchen", "/guide"].map((routePath) =>
      entry(config, {
        anchors: [],
        content: "",
        filePath: `/site/app/routes${routePath}.tsx`,
        frontmatter: {},
        lastmod: new Date("2026-01-02T03:04:05.000Z"),
        routePath,
        source: "tsx",
      })
    )
    const sitemap = generateSitemap(routes, config)
    expect(sitemap).not.toContain("/kit</loc>")
    expect(sitemap).not.toContain("/kit/buttons")
    expect(sitemap).toContain("https://example.com/docs/v3/kitchen</loc>")
    expect(sitemap).toContain("https://example.com/docs/v3/guide</loc>")
  })

  it("lists only prerendered pages, with percent-encoded paths", () => {
    const routes = ["/users/:id", "/v:version/notes", "/a b", "/caf%C3%A9", "/über"].map(
      (routePath) =>
        entry(baseConfig, {
          anchors: [],
          content: "",
          filePath: `/site/app/routes${routePath}.tsx`,
          frontmatter: {},
          lastmod: new Date("2026-01-02T03:04:05.000Z"),
          routePath,
          source: "tsx",
        })
    )
    const locs = [...generateSitemap(routes, baseConfig).matchAll(/<loc>(.*)<\/loc>/gu)].map(
      (match) => match[1]
    )
    expect(locs).toStrictEqual([
      "https://example.com/docs/a%20b",
      "https://example.com/docs/caf%C3%A9",
      "https://example.com/docs/%C3%BCber",
    ])
  })

  it("can exclude the root subtree and keeps frontmatter opt-outs", () => {
    const config = resolveConfig({ title: "Docs", seo: { sitemap: { exclude: ["/"] } } }, "/site")
    expect(generateSitemap(createEntries(config), config)).not.toContain("<url>")
    expect(generateSitemap(entries, baseConfig)).not.toContain("/hidden")
  })

  it("generates sitemap and robots content from route entries and config", () => {
    expect(generateSitemap(entries, baseConfig)).toContain(
      "<loc>https://example.com/docs/guide</loc>"
    )
    expect(generateSitemap(entries, baseConfig)).not.toContain("/hidden")
    expect(generateRobots(baseConfig)).toContain("Sitemap: https://example.com/docs/sitemap.xml")
  })

  it.each([
    { siteUrl: undefined, sitemap: true },
    { siteUrl: "", sitemap: true },
    { siteUrl: "https://example.com", sitemap: false },
  ])("omits unavailable sitemap output: %j", ({ siteUrl, sitemap }) => {
    const config = resolveConfig(
      { title: "Docs", base: "/nested/", siteUrl, seo: { sitemap, llms: false } },
      "/site"
    )
    const assets = createBuildOutputAssets(createEntries(config), config)
    expect(assets.find((asset) => asset.fileName === "sitemap.xml")).toBeUndefined()
    expect(assets.find((asset) => asset.fileName === "robots.txt")?.source).not.toContain(
      "Sitemap:"
    )
  })

  it("emits absolute sitemap URLs and a robots directive under a nested base", () => {
    const config = resolveConfig(
      { title: "Docs", base: "/nested/", siteUrl: "https://example.com", seo: { llms: false } },
      "/site"
    )
    const assets = createBuildOutputAssets(createEntries(config), config)
    expect(assets.find((asset) => asset.fileName === "sitemap.xml")?.source).toContain(
      "<loc>https://example.com/nested/guide</loc>"
    )
    expect(assets.find((asset) => asset.fileName === "robots.txt")?.source).toContain(
      "Sitemap: https://example.com/nested/sitemap.xml"
    )
  })

  it("can migrate unlocalized URLs to the default locale without redirecting other translations", () => {
    const localized = resolveConfig(
      {
        title: "Docs",
        base: "/docs/",
        i18n: {
          defaultLocale: "en",
          redirectUnlocalized: true,
          locales: [{ id: "en" }, { id: "de" }],
        },
      },
      "/site"
    )
    const localizedEntries = createEntries(localized).map((item) => ({
      ...item,
      sourceLocaleId: "en",
    }))
    const redirects = collectRedirects(
      [
        ...localizedEntries,
        ...localizedEntries.map((item) => ({
          ...item,
          routePath: "/de",
          publicPath: "/docs/en/de",
          // A second page with the same redirect source would be a conflict.
          metadata: { ...item.metadata, redirectFrom: [] },
        })),
      ],
      localized
    )
    expect(redirects).toContainEqual({ from: "/docs/guide", to: "/docs/en/guide" })
    expect(redirects).not.toContainEqual(expect.objectContaining({ from: "/docs/de/guide" }))
    expect(redirects).not.toContainEqual(expect.objectContaining({ from: "/docs/de" }))
  })

  it("keeps locale migration redirects inside each route's version scope", () => {
    const config = resolveConfig(
      {
        title: "Docs",
        base: "/project/",
        i18n: {
          defaultLocale: "en",
          redirectUnlocalized: true,
          locales: [{ id: "en" }, { id: "de" }],
        },
        versioning: {
          current: "v6",
          versions: [{ id: "v6", path: "/v6/" }],
          directories: ["guide"],
        },
      },
      "/site"
    )
    const localizedEntries = ["/guide/start", "/news/release"].map((routePath) =>
      entry(config, {
        anchors: [],
        content: "# Page",
        filePath: `/site/app/routes/en${routePath}.md`,
        frontmatter: { title: "Page" },
        lastmod: new Date("2026-11-01"),
        routePath,
        source: "markdown",
        sourceLocaleId: "en",
      })
    )
    const redirects = collectRedirects(localizedEntries, config)
    expect(redirects).toContainEqual({
      from: "/project/v6/guide/start",
      to: "/project/v6/en/guide/start",
    })
    expect(redirects).toContainEqual({
      from: "/project/news/release",
      to: "/project/en/news/release",
    })
    expect(redirects).not.toContainEqual(expect.objectContaining({ from: "/project/guide/start" }))

    const assets = new Map(
      createBuildOutputAssets(localizedEntries, config).map((asset) => [
        asset.fileName,
        asset.source,
      ])
    )
    expect(assets.get("v6/guide/start.md")).toBe(assets.get("v6/en/guide/start.md"))
    expect(assets.get("_redirects")).toContain(
      "/project/v6/guide/start.md /project/v6/en/guide/start.md 301!"
    )
    expect(JSON.parse(assets.get("vercel.json") ?? "{}").redirects).toContainEqual({
      source: "/project/v6/guide/start.md",
      destination: "/project/v6/en/guide/start.md",
      permanent: true,
    })
  })

  it("uses the current version path for sitemap URLs", () => {
    const versionedConfig = resolveConfig(
      {
        title: "Docs",
        base: "/docs/",
        siteUrl: "https://example.com",
        versioning: {
          current: "v3",
          versions: [
            { id: "v3", label: "3.x", path: "/v3/" },
            { id: "v2", label: "2.x", path: "/v2/" },
          ],
        },
      },
      "/site"
    )

    const sitemap = generateSitemap(createEntries(versionedConfig), versionedConfig)

    expect(sitemap).toContain("<loc>https://example.com/docs/v3/guide</loc>")
    expect(sitemap).not.toContain("/docs/v2/")
  })

  it("keeps root asset cross-references on the deployment base for versioned docs", () => {
    const versionedConfig = resolveConfig(
      {
        title: "Docs",
        base: "/docs/",
        siteUrl: "https://example.com",
        versioning: {
          current: "v3",
          versions: [{ id: "v3", label: "3.x", path: "/v3/" }],
        },
      },
      "/site"
    )
    const assets = createBuildOutputAssets(createEntries(versionedConfig), versionedConfig)
    const robots = generateRobots(versionedConfig)
    const llms = assets.find((asset) => asset.fileName === "llms.txt")

    expect(generateSitemap(createEntries(versionedConfig), versionedConfig)).toContain(
      "<loc>https://example.com/docs/v3/guide</loc>"
    )
    expect(robots).toContain("Sitemap: https://example.com/docs/sitemap.xml")
    expect(robots).not.toContain("https://example.com/docs/v3/sitemap.xml")
    expect(llms?.source).toContain("- [Full documentation](https://example.com/docs/llms-full.txt)")
    expect(llms?.source).not.toContain("https://example.com/docs/v3/llms-full.txt")
    expect(llms?.source).toContain("- [Guide](https://example.com/docs/v3/guide.md)")
  })

  it("combines configured and frontmatter redirects for provider outputs", () => {
    const redirects = collectRedirects(entries, {
      ...baseConfig,
      redirects: [{ from: "/legacy", to: "/guide" }],
    })

    expect(redirects).toStrictEqual([
      { from: "/legacy", to: "/guide" },
      { from: "/old-guide", to: "/docs/guide" },
    ])
    expect(generateNetlifyRedirects(redirects)).toContain("/old-guide /docs/guide 301")
    expect(generateVercelRedirects(redirects)).toContain('"source": "/old-guide"')
  })

  it("rejects a redirect source with several targets", () => {
    expect(() =>
      collectRedirects(entries, {
        ...baseConfig,
        redirects: [
          { from: "/legacy", to: "/guide" },
          { from: "/legacy/", to: "/reference" },
          { from: "/old-guide", to: "/elsewhere" },
        ],
      })
    ).toThrow(
      [
        "[ardo] Conflicting redirects:",
        "- /legacy/ redirects to both /guide and /reference. Keep one target.",
        "- /old-guide redirects to both /elsewhere and /docs/guide. Keep one target.",
      ].join("\n")
    )
  })

  it("keeps one redirect when sources and targets differ only by a trailing slash", () => {
    expect(() =>
      collectRedirects(entries, {
        ...baseConfig,
        redirects: [
          { from: "/legacy", to: "/guide" },
          { from: "/legacy/", to: "/guide/" },
        ],
      })
    ).not.toThrow()
  })

  it("rejects a redirect source that is also a page", () => {
    expect(entries.map((item) => item.publicPath)).toContain("/docs/guide")
    expect(() =>
      collectRedirects(entries, {
        ...baseConfig,
        redirects: [
          { from: "/docs/guide/", to: "/" },
          { from: "/guide", to: "/elsewhere" },
        ],
      })
    ).toThrow(
      [
        "- /docs/guide/ redirects to /, but it is also a page.",
        "- /guide redirects to /elsewhere, but it is also a page.",
      ].join(" Remove the redirect or move the page.\n")
    )
  })

  it("adds a static root redirect and versions metadata for versioned docs", () => {
    const versionedConfig = resolveConfig(
      {
        title: "Docs",
        base: "/docs/",
        versioning: {
          current: "v3",
          versions: [
            { id: "v3", label: "3.x", path: "/v3/" },
            { id: "v2", label: "2.x", path: "/v2/" },
          ],
        },
      },
      "/site"
    )
    const versionedEntries = createEntries(versionedConfig)
    const assets = createBuildOutputAssets(versionedEntries, versionedConfig)

    expect(collectRedirects(versionedEntries, versionedConfig)).toContainEqual({
      from: "/",
      to: "/docs/v3/",
    })
    expect(assets.find((asset) => asset.fileName === "index.html")?.source).toContain(
      "url=/docs/v3/"
    )
    expect(assets.find((asset) => asset.fileName === "versions.json")?.source).toBe(
      generateVersionsJson(versionedConfig)
    )
    expect(generateVersionsJson(versionedConfig)).toContain('"path": "/docs/v2/"')
  })

  it("adds locale-prefixed redirects and sitemap URLs when i18n URL prep is active", () => {
    const versionedConfig = resolveConfig(
      {
        title: "Docs",
        base: "/docs/",
        versioning: {
          current: "v3",
          versions: [{ id: "v3", label: "3.x", path: "/v3/" }],
        },
        i18n: {
          defaultLocale: "en",
          locales: [{ id: "en" }, { id: "de" }],
        },
      },
      "/site"
    )
    const versionedEntries = createEntries(versionedConfig)

    expect(collectRedirects(versionedEntries, versionedConfig)).toContainEqual({
      from: "/",
      to: "/docs/v3/en/",
    })
    expect(collectRedirects(versionedEntries, versionedConfig)).toContainEqual({
      from: "/docs/v3/",
      to: "/docs/v3/en/",
    })
    expect(generateSitemap(versionedEntries, versionedConfig)).toContain(
      "<loc>/docs/v3/en/guide</loc>"
    )
    expect(generateVersionsJson(versionedConfig)).toContain('"path": "/docs/v3/"')
    const assets = createBuildOutputAssets(versionedEntries, versionedConfig)
    expect(assets.find((asset) => asset.fileName === "v3/index.html")?.source).toContain(
      "url=/docs/v3/en/"
    )
    expect(assets.some((asset) => asset.fileName === "docs/v3/index.html")).toBe(false)
    expect(assets.find((asset) => asset.fileName === "_redirects")?.source).toContain(
      "/docs/v3/ /docs/v3/en/ 301"
    )
    expect(assets.some((asset) => asset.fileName === "old-guide/index.html")).toBe(true)
  })

  it("can keep root pages when versioning disables root redirects", () => {
    const versionedConfig = resolveConfig(
      {
        title: "Docs",
        versioning: {
          current: "v3",
          rootRedirect: false,
          versions: [{ id: "v3", path: "/v3/" }],
        },
        i18n: {
          defaultLocale: "en",
          locales: [{ id: "en" }],
        },
      },
      "/site"
    )

    const redirects = collectRedirects(createEntries(versionedConfig), versionedConfig)

    expect(redirects).not.toContainEqual({ from: "/", to: "/v3/en/" })
    expect(redirects).not.toContainEqual({ from: "/v3/", to: "/v3/en/" })
  })

  it("emits generated llms text assets from markdown route entries", () => {
    const assets = createBuildOutputAssets(entries, baseConfig)
    const llms = assets.find((asset) => asset.fileName === "llms.txt")
    const llmsFull = assets.find((asset) => asset.fileName === "llms-full.txt")

    expect(llms?.source).toContain("# Docs")
    expect(llms?.source).toContain(
      "- [Guide](https://example.com/docs/guide.md): Guide description"
    )
    expect(llms?.source).toContain("- [Full documentation](https://example.com/docs/llms-full.txt)")
    expect(llmsFull?.source).toContain("## Guide")
    expect(llmsFull?.source).toContain("Source: https://example.com/docs/guide")
    expect(llmsFull?.source).toContain("Keep this text.")
    expect(llmsFull?.source).toContain(
      "Wrap with `<ArdoRoot>` and close via `</ArdoRoot>` in your entry."
    )
    expect(llmsFull?.source).toContain("<Demo />")
    expect(llmsFull?.source).toContain("export const value = true")
    expect(llmsFull?.source).not.toContain("import Demo")
    expect(llmsFull?.source).not.toContain("<Tip>")
    expect(llmsFull?.source).not.toContain("export default function Home")
  })

  it("leaves search records to the client's search index chunk", () => {
    const assets = createBuildOutputAssets(entries, baseConfig)

    expect(assets.filter((asset) => asset.fileName.startsWith("search/"))).toStrictEqual([])
  })

  it("writes a Markdown file for each Markdown page, and none when llms is off", () => {
    const fileNames = createBuildOutputAssets(entries, baseConfig).map((asset) => asset.fileName)
    expect(fileNames.filter((fileName) => fileName.endsWith(".md")).sort()).toStrictEqual([
      "guide.md",
      "hidden.md",
      "old-guide.md",
    ])

    expect(
      createBuildOutputAssets(entries, { ...baseConfig, seo: { llms: false } }).some((asset) =>
        asset.fileName.endsWith(".md")
      )
    ).toBe(false)
  })

  it("copies authored redirect targets that have Markdown files", () => {
    const config = {
      ...baseConfig,
      redirects: [
        { from: "/legacy", to: "/docs/old-guide#overview" },
        { from: "/external", to: "https://example.net/another-site" },
        { from: "/old-home", to: "/docs/" },
      ],
    }
    const assets = new Map(
      createBuildOutputAssets(entries, config).map((asset) => [asset.fileName, asset.source])
    )
    expect(assets.get("legacy.md")).toBe(assets.get("guide.md"))
    expect(assets.get("old-guide.md")).toBe(assets.get("guide.md"))
    expect(assets.has("external.md")).toBe(false)
    expect(assets.has("old-home.md")).toBe(false)
    expect(assets.get("_redirects")).not.toContain("/docs/legacy.md ")
    expect(assets.get("_redirects")).toContain("/docs/old-guide.md /docs/guide.md 301!")
    expect(JSON.parse(assets.get("vercel.json") ?? "{}").redirects).toContainEqual({
      source: "/docs/legacy.md",
      destination: "/docs/guide.md#overview",
      permanent: true,
    })
  })

  it("allows llms generation to be disabled or customized", () => {
    expect(
      createBuildOutputAssets(entries, {
        ...baseConfig,
        seo: { llms: false },
      }).some((asset) => asset.fileName === "llms.txt")
    ).toBe(false)

    const customAssets = createBuildOutputAssets(entries, {
      ...baseConfig,
      seo: {
        llms: {
          fullFileName: "context.md",
          includeFull: false,
          indexFileName: "ai.txt",
          title: "AI Context",
        },
      },
    })

    expect(customAssets.some((asset) => asset.fileName === "ai.txt")).toBe(true)
    expect(customAssets.some((asset) => asset.fileName === "context.md")).toBe(false)
    expect(customAssets.find((asset) => asset.fileName === "ai.txt")?.source).toContain(
      "# AI Context"
    )
  })
})

describe("redirect pages", () => {
  it("keeps a target with markup inside the redirect script", () => {
    const to = "/new/</script><script>alert(1)</script><!--\u2028"
    const html = generateRedirectHtml(to)
    const script = html.split("<script>")[1].split("</script>")[0]
    expect(html.match(/<script>/gu)).toHaveLength(1)
    expect(html.match(/<\/script>/gu)).toHaveLength(1)
    expect(script).not.toContain("<")
    expect(script).not.toContain("\u2028")
    expect(script).toContain(String.raw`"/new/\u003c/script\u003e`)
    const literal = script.split("new URL(")[1].split(",location.href")[0]
    expect(JSON.parse(literal)).toBe(to)
  })
})

describe("robots Content Signals", () => {
  it("adds no Content-Signal line unless a signal is set", () => {
    expect(generateRobots(baseConfig)).not.toContain("Content-Signal")
    expect(
      generateRobots(
        resolveConfig({ title: "Docs", seo: { robots: { contentSignals: {} } } }, "/site")
      )
    ).not.toContain("Content-Signal")
  })

  it("writes only the configured signals, after the user agent and before the rules", () => {
    const config = resolveConfig(
      {
        title: "Docs",
        siteUrl: "https://example.com",
        seo: {
          robots: {
            contentSignals: { search: true, aiInput: true, aiTrain: false },
          },
        },
      },
      "/site"
    )

    expect(generateRobots(config).split("\n").slice(0, 3)).toStrictEqual([
      "User-agent: *",
      "Content-Signal: search=yes, ai-input=yes, ai-train=no",
      "Allow: /",
    ])
  })

  it("writes a partial policy with only the signal that is set", () => {
    const config = resolveConfig(
      { title: "Docs", seo: { robots: { contentSignals: { aiTrain: false } } } },
      "/site"
    )

    expect(generateRobots(config)).toContain("Content-Signal: ai-train=no\n")
    expect(generateRobots(config)).not.toContain("search=")
  })
})

it("redirects an unversioned localized site root to its default language", () => {
  const config = resolveConfig(
    { title: "Docs", base: "/project/", i18n: { defaultLocale: "de", locales: [{ id: "de" }] } },
    "/site"
  )
  expect(collectRedirects([], config)).toContainEqual({ from: "/project/", to: "/project/de/" })
})

describe("trailingSlashWarning", () => {
  it("warns when siteUrl is set and trailingSlash is not", () => {
    expect(trailingSlashWarning({ siteUrl: "https://example.com" })).toContain(
      "siteUrl is set but trailingSlash is not"
    )
  })

  it.each([
    { siteUrl: "", trailingSlash: undefined },
    { siteUrl: "https://example.com", trailingSlash: true },
    { siteUrl: "https://example.com", trailingSlash: false },
  ])("stays quiet for %j", (config) => {
    expect(trailingSlashWarning(config)).toBeUndefined()
  })
})
