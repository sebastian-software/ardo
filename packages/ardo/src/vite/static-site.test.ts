import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"
import { createLogger } from "vite"

import { findNotFoundPage } from "./preview-static"
import {
  checkSiteLinks,
  createAssetResolver,
  prerenderSite,
  resolvePageDirectory,
  toHtmlFile,
  uniquePrerenderPaths,
} from "./static-site"
import { toPagePath } from "./dev-render"

describe("createAssetResolver", () => {
  const manifest = {
    "virtual:ardo/entry-client": {
      file: "assets/entry-client.js",
      css: ["assets/entry-client.css"],
      imports: ["_shared.js"],
      isEntry: true,
    },
    "_shared.js": { file: "assets/shared.js" },
    "app/routes/guide.mdx": {
      file: "assets/guide.js",
      css: ["assets/guide.css"],
      imports: ["_shared.js", "_doc.js"],
      isDynamicEntry: true,
    },
    "_doc.js": { file: "assets/doc.js", css: ["assets/doc.css"] },
  }

  it("collects the entry, the route chunk, and their stylesheets once", () => {
    const assets = createAssetResolver(manifest, "/v6/")

    expect(assets("app/routes/guide.mdx")).toStrictEqual({
      entry: "/v6/assets/entry-client.js",
      modulePreloads: ["/v6/assets/shared.js", "/v6/assets/guide.js", "/v6/assets/doc.js"],
      page: "/v6/assets/guide.js",
      stylesheets: ["/v6/assets/entry-client.css", "/v6/assets/guide.css", "/v6/assets/doc.css"],
    })
    expect(assets(undefined).stylesheets).toStrictEqual(["/v6/assets/entry-client.css"])
    expect(assets(undefined)).not.toHaveProperty("page")
  })

  it("names a page chunk only for a dynamic-entry record", () => {
    const assets = createAssetResolver(
      {
        ...manifest,
        "app/routes/static.tsx": { file: "assets/static.js", imports: ["_shared.js"] },
      },
      "./"
    )

    expect(assets("app/routes/guide.mdx").page).toBe("./assets/guide.js")
    // A route without its own dynamic-entry chunk is loaded through the loader table.
    expect(assets("app/routes/static.tsx")).not.toHaveProperty("page")
    expect(assets("app/routes/missing.mdx")).not.toHaveProperty("page")
    // The entry record is not a page, even though a route id could name it.
    expect(assets("virtual:ardo/entry-client")).not.toHaveProperty("page")
    expect(assets(undefined)).not.toHaveProperty("page")
  })

  it("preloads the generated sidebars a page rendered, and no other section's", () => {
    const assets = createAssetResolver(
      {
        ...manifest,
        "../../virtual:ardo/generated-sidebars?section=en%3Aguide": {
          file: "assets/sidebar-en-guide.js",
          isDynamicEntry: true,
        },
        "../../virtual:ardo/generated-sidebars?section=en%3Aapi": {
          file: "assets/sidebar-en-api.js",
          isDynamicEntry: true,
        },
      },
      "/"
    )

    expect(assets("app/routes/guide.mdx", ["en:guide"]).modulePreloads).toStrictEqual([
      "/assets/shared.js",
      "/assets/sidebar-en-guide.js",
      "/assets/guide.js",
      "/assets/doc.js",
    ])
    expect(assets(undefined, ["en:api", "missing"]).modulePreloads).toStrictEqual([
      "/assets/shared.js",
      "/assets/sidebar-en-api.js",
    ])
  })

  it("rejects a client build without an entry", () => {
    expect(() => createAssetResolver({}, "/")).toThrow("no entry chunk")
  })
})

describe("output layout", () => {
  it("places versioned pages below the deployment root", () => {
    expect(resolvePageDirectory("/out", "/v6/", "/")).toBe(path.join("/out", "v6"))
    expect(resolvePageDirectory("/out", "/repo/v6/", "/repo/")).toBe(path.join("/out", "v6"))
    expect(resolvePageDirectory("/out", "/repo/", "/repo/")).toBe(path.join("/out"))
  })

  it("writes each page as a folder index", () => {
    expect(toHtmlFile("/")).toBe("index.html")
    expect(toHtmlFile("/guide/intro")).toBe("guide/intro/index.html")
    expect(toHtmlFile("/guide/intro/")).toBe("guide/intro/index.html")
  })

  it("rejects pages whose files differ only in letter case, naming both route files", () => {
    const server = {
      getStaticPaths: () => ["/", "/Guide", "/guide/"],
      routes: [
        { id: "routes/Guide.md", path: "/Guide" },
        { id: "routes/guide/index.md", path: "/guide/" },
      ],
    }

    expect(() => uniquePrerenderPaths(server)).toThrow(
      "[ardo] Duplicate prerender output guide/index.html: /Guide (routes/Guide.md) and /guide/ (routes/guide/index.md) write the same file."
    )
    // Final sigma folds to sigma; a decomposed accent matches the composed letter.
    for (const pair of [
      ["/Σ", "/ς"],
      ["/Straße", "/STRAẞE"],
      ["/caf\u00e9", "/cafe\u0301"],
    ]) {
      expect(() => uniquePrerenderPaths({ getStaticPaths: () => pair, routes: [] })).toThrow(
        "Duplicate prerender output"
      )
    }
    expect(
      uniquePrerenderPaths({ ...server, getStaticPaths: () => ["/", "/Guide"] })
    ).toStrictEqual(["/", "/Guide"])
  })
})

function request(url: string, accept = "text/html", method = "GET") {
  return {
    headers: { accept },
    method,
    originalUrl: url,
    url,
  }
}

describe("dev page requests", () => {
  it.each([
    ["/", "/", "/"],
    ["/guide/intro", "/", "/guide/intro"],
    ["/guide/intro/", "/", "/guide/intro/"],
    ["/v6", "/v6/", "/"],
    ["/v6/guide/", "/v6/", "/guide/"],
    ["/v6/index.html", "/v6/", "/"],
    ["/caf%C3%A9", "/", "/caf\u00e9"],
  ])("maps %s with base %s to the page %s", (url, base, page) => {
    expect(toPagePath(request(url), base)).toBe(page)
  })

  it.each([
    ["/assets/app.js", "/"],
    ["/@vite/client", "/"],
    ["/__ardo", "/"],
    ["/other/page", "/v6/"],
  ])("leaves %s with base %s to Vite", (url, base) => {
    expect(toPagePath(request(url), base)).toBeUndefined()
  })

  it("only answers HTML reads", () => {
    expect(toPagePath(request("/guide", "application/json"), "/")).toBeUndefined()
    expect(toPagePath(request("/guide", "text/html", "POST"), "/")).toBeUndefined()
    expect(toPagePath(request("/guide", "*/*"), "/")).toBe("/guide")
  })
})

describe("preview 404 pages", () => {
  let outDir: string | undefined

  afterEach(() => {
    if (outDir != null) rmSync(outDir, { recursive: true, force: true })
  })

  it("serves the closest 404 page", () => {
    outDir = mkdtempSync(path.join(os.tmpdir(), "ardo-preview-"))
    mkdirSync(path.join(outDir, "v6"), { recursive: true })
    writeFileSync(path.join(outDir, "v6/404.html"), "missing")

    expect(findNotFoundPage(outDir, "v6/guide/missing")).toBe(path.join(outDir, "v6/404.html"))
    expect(findNotFoundPage(outDir, "other/missing")).toBeUndefined()
  })
})

describe("prerendered asset directory", () => {
  let directory: string

  afterEach(() => rmSync(directory, { recursive: true, force: true }))

  it("moves a custom build.assetsDir into the version folder", async () => {
    directory = mkdtempSync(path.join(os.tmpdir(), "ardo-prerender-assets-"))
    mkdirSync(path.join(directory, ".vite"))
    mkdirSync(path.join(directory, "static/js"), { recursive: true })
    writeFileSync(path.join(directory, "static/js/client.js"), "client")
    writeFileSync(
      path.join(directory, ".vite/manifest.json"),
      JSON.stringify({ "entry-client": { file: "static/js/client.js", isEntry: true } })
    )
    const serverEntry = path.join(directory, "server.mjs")
    writeFileSync(
      serverEntry,
      `export function getStaticPaths() { return [] }
      export async function renderPage() { return { html: "", status: 404 } }`
    )

    await prerenderSite({
      assetsDir: "static/js",
      base: "/v6/",
      deploymentBase: "/",
      clientDir: directory,
      logger: createLogger("silent"),
      serverEntry,
    })

    expect(readFileSync(path.join(directory, "v6/static/js/client.js"), "utf8")).toBe("client")
    expect(existsSync(path.join(directory, "static/js"))).toBe(false)
  })

  it("keeps prepared images at the deployment root, where their URLs point", async () => {
    directory = mkdtempSync(path.join(os.tmpdir(), "ardo-prerender-assets-"))
    mkdirSync(path.join(directory, ".vite"))
    mkdirSync(path.join(directory, "assets/posts"), { recursive: true })
    writeFileSync(path.join(directory, "assets/client.js"), "client")
    writeFileSync(path.join(directory, "assets/posts/abc.avif"), "image")
    writeFileSync(
      path.join(directory, ".vite/manifest.json"),
      JSON.stringify({ "entry-client": { file: "assets/client.js", isEntry: true } })
    )
    const serverEntry = path.join(directory, "server.mjs")
    writeFileSync(
      serverEntry,
      `export function getStaticPaths() { return [] }
      export async function renderPage() { return { html: "", status: 404 } }`
    )

    await prerenderSite({
      base: "/project/v6/",
      deploymentBase: "/project/",
      clientDir: directory,
      logger: createLogger("silent"),
      rootAssets: ["assets/posts/abc.avif", "images/provider.png"],
      serverEntry,
    })

    expect(readFileSync(path.join(directory, "v6/assets/client.js"), "utf8")).toBe("client")
    expect(readFileSync(path.join(directory, "assets/posts/abc.avif"), "utf8")).toBe("image")
    expect(existsSync(path.join(directory, "v6/assets/posts"))).toBe(false)
  })
})

describe("prerender response status", () => {
  let directory: string

  afterEach(() => rmSync(directory, { recursive: true, force: true }))

  function render(status: number, { base = "/", deploymentBase = "/", rootFallback = "" } = {}) {
    directory = mkdtempSync(path.join(os.tmpdir(), "ardo-prerender-status-"))
    mkdirSync(path.join(directory, ".vite"))
    if (rootFallback !== "") writeFileSync(path.join(directory, "404.html"), rootFallback)
    writeFileSync(
      path.join(directory, ".vite/manifest.json"),
      JSON.stringify({
        "entry-client": { file: "assets/client.js", isEntry: true },
      })
    )
    const serverEntry = path.join(directory, "server.mjs")
    writeFileSync(
      serverEntry,
      `
      export const routes = [{ path: "/guide", id: "app/routes/guide.mdx" }];
      export function getStaticPaths() { return ["/guide"]; }
      export async function renderPage(page, options) {
        return { html: options.notFound ? "Intentional not found" : "Guide content", status: options.notFound ? 404 : ${status} };
      }
    `
    )
    return prerenderSite({
      base,
      deploymentBase,
      clientDir: directory,
      logger: createLogger("silent"),
      serverEntry,
    })
  }

  it.each([301, 404, 500])(
    "rejects HTTP %i for an authored route before writing its HTML",
    async (status) => {
      await expect(render(status)).rejects.toThrow(
        `[ardo] Could not prerender "/guide" (app/routes/guide.mdx): Renderer returned HTTP ${status}.`
      )
      expect(existsSync(path.join(directory, "guide/index.html"))).toBe(false)
    }
  )

  it("writes successful pages and the intentional 404 artifact", async () => {
    await expect(render(200)).resolves.toBe(1)
    expect(readFileSync(path.join(directory, "guide/index.html"), "utf8")).toBe("Guide content")
    expect(readFileSync(path.join(directory, "404.html"), "utf8")).toBe("Intentional not found")
  })

  it.each([
    { rootFallback: "", expected: "Intentional not found" },
    { rootFallback: "Custom fallback", expected: "Custom fallback" },
  ])(
    "supplies the deployment fallback beside version folders ($expected)",
    async ({ rootFallback, expected }) => {
      await render(200, { base: "/project/v6/", deploymentBase: "/project/", rootFallback })
      expect(readFileSync(path.join(directory, "404.html"), "utf8")).toBe(expected)
      expect(readFileSync(path.join(directory, "v6/404.html"), "utf8")).toBe(
        "Intentional not found"
      )
    }
  )
})

describe("checkSiteLinks", () => {
  let clientDir: string
  const messages: { info: string[]; warn: string[] } = { info: [], warn: [] }
  const logger = createLogger("silent")
  logger.info = (message) => messages.info.push(message)
  logger.warn = (message) => messages.warn.push(message)

  afterEach(() => {
    rmSync(clientDir, { recursive: true, force: true })
    messages.info.length = 0
    messages.warn.length = 0
    vi.unstubAllEnvs()
  })

  function site(files: Record<string, string>) {
    clientDir = mkdtempSync(path.join(os.tmpdir(), "ardo-links-"))
    for (const [file, content] of Object.entries(files)) {
      mkdirSync(path.dirname(path.join(clientDir, file)), { recursive: true })
      writeFileSync(path.join(clientDir, file), content)
    }
  }

  function run(linkCheck: Parameters<typeof checkSiteLinks>[0]["linkCheck"] = {}) {
    return checkSiteLinks({
      clientDir,
      deploymentBase: "/",
      linkCheck,
      logger,
      versioning: {
        current: "v6",
        versions: [
          { id: "v6", path: "/v6/" },
          { id: "v5", path: "/v5/" },
        ],
      },
    })
  }

  it("logs a clean build and accepts the archived versions", async () => {
    site({
      "v6/index.html": '<a href="/v6/guide/#setup">Guide</a><a href="/v5/guide/">v5</a>',
      "v6/guide/index.html": '<h2 id="setup">Setup</h2>',
      "versions.json": '{ "current": "v6", "versions": [{ "path": "/v6/" }, { "path": "/v5/" }] }',
    })

    await run()

    expect(messages.warn).toStrictEqual([])
    expect(messages.info).toStrictEqual(["[ardo] Checked 4 internal links in 2 pages"])
  })

  it("warns locally and fails by default in CI, with an explicit override", async () => {
    vi.stubEnv("CI", undefined)
    site({ "v6/index.html": '<a href="/v6/gone/">Gone</a>\n<a href="/v4/">v4</a>' })

    await run()

    expect(messages.warn).toStrictEqual([
      [
        "[ardo] 2 broken internal links in build output (2 internal links in 1 pages):",
        "v6/index.html:1 broken link /v6/gone/",
        "v6/index.html:2 broken link /v4/",
      ].join("\n"),
    ])
    await expect(run({ level: "error" })).rejects.toThrow("[ardo] 2 broken internal links")
    vi.stubEnv("CI", "true")
    await expect(run()).rejects.toThrow("[ardo] 2 broken internal links")
    await expect(run({ level: "warn" })).resolves.toBeUndefined()
  })

  it("skips excluded targets, anchors on request, and the whole check when disabled", async () => {
    site({
      "v6/index.html":
        '<a href="/v6/storybook/">Storybook</a><a href="/blog/">Blog</a><a href="#nope">Top</a>',
    })

    await run({ exclude: ["/v6/storybook/**", "/blog/**"], checkAnchors: false })
    expect(messages.warn).toStrictEqual([])

    await run({ enabled: false })
    expect(messages.info).toHaveLength(1)
  })
})
