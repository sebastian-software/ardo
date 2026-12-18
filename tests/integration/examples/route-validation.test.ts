import { spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { afterEach, describe, expect, it } from "vitest"

import { assertDevSSR } from "./dev-server"
import { createTestProject } from "./project"

const directories: string[] = []
afterEach(() => {
  for (const directory of directories.splice(0))
    fs.rmSync(directory, { recursive: true, force: true })
})

function project(replaceRoutes = false): string {
  const directory = fs.realpathSync(createTestProject(undefined, { replaceRoutes }))
  directories.push(directory)
  return directory
}

function writeRoute(directory: string, file: string, content: string): void {
  const target = path.join(directory, "app/routes", file)
  fs.mkdirSync(path.dirname(target), { recursive: true })
  fs.writeFileSync(target, content)
}

function build(directory: string) {
  const result = spawnSync(
    "pnpm",
    ["--config.verifyDepsBeforeRun=false", "exec", "ardo", "build"],
    {
      cwd: directory,
      encoding: "utf8",
      timeout: 120_000,
    }
  )
  if (result.error != null) throw result.error
  return { status: result.status, output: `${result.stdout}\n${result.stderr}` }
}

describe("real CLI route validation", () => {
  it("reports invalid frontmatter at a relative source location and ignores unknown keys by default", () => {
    const directory = project(true)
    writeRoute(
      directory,
      "index.md",
      '---\ntitle: Page\n"order": first\ntitel: Page\n---\n\n## Details\n'
    )
    const result = build(directory)

    expect(result.status, result.output).toBe(0)
    expect(result.output).toContain(
      'app/routes/index.md:3:1 order: expected a number, got "first".'
    )
    expect(result.output).not.toContain('Unknown field "titel"')
  })

  it.each([
    { existing: "home.tsx", added: "index.mdx", url: "/" },
    {
      existing: "guide/getting-started.mdx",
      added: "guide/getting-started.md",
      url: "/guide/getting-started",
    },
  ])("rejects $added colliding with $existing", ({ existing, added, url }) => {
    const directory = project()
    writeRoute(directory, added, "# Duplicate page\n")
    const result = build(directory)

    expect(result.status).toBe(1)
    expect(result.output).toContain(`Multiple route files resolve to the same URL:`)
    expect(result.output).toContain(url)
    expect(result.output).toContain(path.join(directory, "app/routes", existing))
    expect(result.output).toContain(path.join(directory, "app/routes", added))
    expect(fs.existsSync(path.join(directory, "build/client/index.html"))).toBe(false)
  })

  it("rejects a hash in a route filename with an actionable build error", () => {
    const directory = project()
    writeRoute(directory, "guide/c#-6.0.mdx", "# C Sharp\n")
    const result = build(directory)

    expect(result.status).toBe(1)
    expect(result.output).toContain("URL-reserved character (# or ?)")
    expect(result.output).toContain(path.join(directory, "app/routes/guide/c#-6.0.mdx"))
    expect(result.output).toContain("Rename the file or directory")
    expect(fs.existsSync(path.join(directory, "build/client/index.html"))).toBe(false)
  })

  it("fails instead of publishing a 404 document for a route without a default export", () => {
    const directory = project()
    writeRoute(
      directory,
      "named-only.tsx",
      "export function NamedOnly() { return <h1>Named Only Page</h1> }\n"
    )
    const result = build(directory)

    expect(result.status).toBe(1)
    expect(result.output).toContain(
      '[ardo] Route "app/routes/named-only.tsx" must export a default page component.'
    )
    expect(fs.existsSync(path.join(directory, "build/client/named-only/index.html"))).toBe(false)
  })

  it("returns 404 in development for a dynamic route without static paths", async () => {
    const directory = project()
    writeRoute(
      directory,
      "users/$id.tsx",
      "export default function Detail() { return <h1>Detail</h1> }"
    )
    await assertDevSSR(directory, {
      async afterFirstResponse({ origin }) {
        const response = await fetch(`${origin}/users/42/`)
        expect(response.status).toBe(404)
      },
    })
  })

  it("builds translations, warns on dynamic routes and keeps the intentional 404 artifact", () => {
    const directory = project()
    fs.rmSync(path.join(directory, "app/routes"), { recursive: true })
    writeRoute(directory, "en/guide/$id.md", "---\ntitle: [invalid\n---\n# Skipped page\n")
    for (const locale of ["en", "de"]) {
      writeRoute(
        directory,
        `${locale}/home.tsx`,
        `export default function Home() { return <h1>${locale} Home</h1> }`
      )
      writeRoute(directory, `${locale}/guide/intro.mdx`, `# ${locale} Guide\n`)
      writeRoute(
        directory,
        `${locale}/guide/$slug.tsx`,
        "export default function DynamicPage() { return <h1>Dynamic Page</h1> }"
      )
    }
    fs.writeFileSync(
      path.join(directory, "ardo.config.ts"),
      `
      import { defineArdoConfig } from "ardo/config";
      export default defineArdoConfig({
        title: "Route validation",
        versioning: { current: "v6", versions: [{ id: "v6", path: "/v6/" }] },
        i18n: { defaultLocale: "en", locales: [{ id: "en" }, { id: "de" }] },
      });
    `
    )
    const result = build(directory)

    expect(result.status, result.output).toBe(0)
    expect(result.output).toContain("Prerendered 4 pages")
    expect(result.output).toContain("$slug.tsx: This dynamic route has no static paths")
    for (const locale of ["en", "de"]) {
      const html = fs.readFileSync(
        path.join(directory, `build/client/v6/${locale}/guide/intro/index.html`),
        "utf8"
      )
      expect(html).toContain(`${locale} Guide`)
      expect(html).not.toContain("Skipped page")
      expect(
        fs.existsSync(path.join(directory, `build/client/v6/${locale}/guide/:slug/index.html`))
      ).toBe(false)
    }
    expect(fs.readFileSync(path.join(directory, "build/client/v6/404.html"), "utf8")).toContain(
      "Error 404"
    )
  })
})

function partialProject(options: string): string {
  const directory = checkProject()
  fs.rmSync(path.join(directory, "app/routes"), { recursive: true })
  writeRoute(directory, "en/home.md", "# English home\n\n[Install](/guide/install)\n")
  writeRoute(directory, "en/guide/install.md", "# Installation instructions\n")
  writeRoute(directory, "en/guide/intro.md", "# English introduction\n")
  writeRoute(directory, "de/guide/intro.md", "# Deutsche Einführung\n")
  fs.writeFileSync(
    path.join(directory, "ardo.config.ts"),
    `export default {
        siteUrl: "https://docs.example.com",
        base: "/project/",
        trailingSlash: true,
        i18n: { defaultLocale: "en", locales: [{ id: "en" }, { id: "de" }], ${options} },
      }`
  )
  return directory
}

describe("partial translations", () => {
  it("keeps the complete-translation requirement by default", () => {
    const directory = partialProject("")
    const result = build(directory)
    expect(result.status, result.output).toBe(1)
    expect(result.output).toContain("/guide/install: missing de translation")
  })

  it("builds fallback pages and preserves unprefixed default URLs", () => {
    const directory = partialProject(
      'fallback: "defaultLocale", prefixDefaultLocale: false, redirectUnlocalized: true'
    )
    const result = build(directory)
    expect(result.status, result.output).toBe(0)
    expect(check(directory)).toMatchObject({
      status: 0,
      findings: [
        expect.objectContaining({
          rule: "i18n",
          severity: "warning",
          message: expect.stringContaining("/guide/install: missing de translation"),
        }),
      ],
    })

    const output = (file: string) =>
      fs.readFileSync(path.join(directory, "build/client", file), "utf8")
    const defaultHtml = output("guide/install/index.html")
    expect(defaultHtml).toContain('<html lang="en"')
    expect(defaultHtml).toContain(
      'rel="canonical" href="https://docs.example.com/project/guide/install/"'
    )
    expect(defaultHtml).not.toMatch(/hreflang="de"/iu)
    expect(defaultHtml).not.toContain("This page has not been translated yet")
    expect(fs.existsSync(path.join(directory, "build/client/en/guide/install/index.html"))).toBe(
      false
    )
    expect(output("index.html")).toContain("English home")
    expect(output("de/index.html")).toContain('href="/project/de/guide/install/"')

    const fallbackHtml = output("de/guide/install/index.html")
    expect(fallbackHtml).toContain('<html lang="de"')
    expect(fallbackHtml).toContain('<div lang="en" dir="ltr">')
    expect(fallbackHtml).toContain("Installation instructions")
    expect(fallbackHtml).toContain("This page has not been translated yet")
    expect(fallbackHtml).toContain(
      'rel="canonical" href="https://docs.example.com/project/guide/install/"'
    )
    expect(fallbackHtml).toMatch(
      /rel="alternate" hreflang="en" href="https:\/\/docs.example.com\/project\/guide\/install\/"/iu
    )
    expect(fallbackHtml).not.toMatch(/hreflang="de"/iu)
    expect(output("sitemap.xml")).not.toContain("/de/guide/install/")

    const translated = output("de/guide/intro/index.html")
    expect(translated).toContain("Deutsche Einführung")
    expect(translated).not.toContain("This page has not been translated yet")
    expect(translated).toMatch(
      /hreflang="de" href="https:\/\/docs.example.com\/project\/de\/guide\/intro\/"/iu
    )
  })

  it("serves a fallback in development and retains the default prefix when configured", async () => {
    const directory = partialProject('fallback: "defaultLocale"')
    await assertDevSSR(directory, {
      pathname: "/project/de/guide/install/",
      contains: "Installation instructions",
      pages: [{ pathname: "/project/en/guide/install/", contains: ["Installation instructions"] }],
      async afterFirstResponse({ html }) {
        expect(html).toContain("This page has not been translated yet")
        expect(html).toContain(
          'rel="canonical" href="https://docs.example.com/project/en/guide/install/"'
        )
      },
    })
  })
})

function check(directory: string, ...args: string[]) {
  const result = spawnSync(
    "pnpm",
    ["--config.verifyDepsBeforeRun=false", "exec", "ardo", "check", "--format", "json", ...args],
    {
      cwd: directory,
      env: { ...process.env, CI: "false" },
      encoding: "utf8",
      timeout: 120_000,
    }
  )
  if (result.error != null) throw result.error
  return { status: result.status, findings: JSON.parse(result.stdout) as unknown }
}

function checkProject(): string {
  const directory = project()
  fs.rmSync(path.join(directory, "app/routes"), { recursive: true })
  fs.rmSync(path.join(directory, "app/root.tsx"), { force: true })
  writeRoute(directory, "home.md", "# Home\n")
  fs.writeFileSync(
    path.join(directory, "ardo.config.ts"),
    'export default { siteUrl: "https://docs.example.com" }'
  )
  return directory
}

describe("real CLI check", () => {
  it("reports duplicate routes and missing translations", () => {
    const directory = checkProject()
    fs.rmSync(path.join(directory, "app/routes"), { recursive: true })
    fs.writeFileSync(
      path.join(directory, "ardo.config.ts"),
      'export default { siteUrl: "https://docs.example.com", i18n: { defaultLocale: "en", locales: [{ id: "en" }, { id: "de" }] } }'
    )
    writeRoute(directory, "en/home.mdx", "# Home\n")
    expect(check(directory)).toMatchObject({
      status: 1,
      findings: [
        expect.objectContaining({
          rule: "i18n",
          message: expect.stringContaining("missing de translation"),
        }),
      ],
    })
    writeRoute(directory, "en/home.md", "# Duplicate\n")
    expect(check(directory)).toMatchObject({
      status: 1,
      findings: [
        expect.objectContaining({
          rule: "routes",
          message: expect.stringContaining("Multiple route files resolve to the same URL"),
        }),
      ],
    })
  })

  it("locates parser errors in authored Markdown and MDX in check and build", () => {
    const directory = checkProject()
    writeRoute(directory, "bad.mdx", "---\ntitle: Café\n---\n\n# Bad\n\n<Tip>\n\nMissing close.\n")
    writeRoute(directory, "html.md", "# Raw HTML\n\n<div>HTML</div>\n")
    writeRoute(directory, "yaml.md", "---\ntitle: [open\n---\n# Invalid YAML\n")
    expect(check(directory)).toMatchObject({
      status: 1,
      findings: [
        expect.objectContaining({
          file: "app/routes/bad.mdx",
          line: 7,
          column: 1,
          frame: expect.stringContaining("7 | <Tip>\n  | ^"),
          message: "unclosed <Tip>",
        }),
        expect.objectContaining({
          file: "app/routes/html.md",
          line: 3,
          column: 1,
          message: expect.stringContaining("raw HTML in Markdown"),
        }),
        expect.objectContaining({
          file: "app/routes/yaml.md",
          message: expect.stringContaining("Invalid YAML frontmatter"),
        }),
      ],
    })
    const result = build(directory)
    expect(result.status).toBe(1)
    expect(result.output.match(/app\/routes\/bad\.mdx:7:1 unclosed <Tip>/gu)).toHaveLength(1)
    expect(result.output).not.toContain("node_modules/.pnpm")
  })

  it("locates unresolved MDX imports and Ferromark's nesting limit in check and build", () => {
    const directory = checkProject()
    writeRoute(
      directory,
      "broken.mdx",
      "---\ntitle: Broken\n---\n\n# Broken\n\nText.\n\nimport { Thing } from '../Missing'\n\n<Thing />\n"
    )
    expect(check(directory)).toMatchObject({
      status: 1,
      findings: [
        expect.objectContaining({
          file: "app/routes/broken.mdx",
          line: 9,
          column: 23,
          frame: expect.stringContaining("9 | import { Thing } from '../Missing'"),
          message: "Could not resolve '../Missing'",
        }),
      ],
    })
    let result = build(directory)
    expect(result.status).toBe(1)
    expect(result.output).toContain("app/routes/broken.mdx:9:23 Could not resolve '../Missing'")
    expect(result.output).not.toContain('"../Missing";')

    fs.rmSync(path.join(directory, "app/routes/broken.mdx"))
    writeRoute(directory, "deep.md", `# Deep\n\n${"> ".repeat(101)}quote\n`)
    result = build(directory)
    expect(result.status).toBe(1)
    expect(result.output).toContain("app/routes/deep.md:3:")
    expect(result.output).toContain("nesting too deep: maximum depth is 100")
    expect(result.output).not.toContain("Span {")
  })

  it("resolves built-ins, authored imports, and the site's component map", () => {
    const directory = checkProject()
    fs.writeFileSync(
      path.join(directory, "app/root.tsx"),
      'import { ArdoRoot } from "ardo/ui";\nexport default function Root() { return <ArdoRoot components={{ Mapped: () => <b>Mapped</b> }} /> }'
    )
    fs.writeFileSync(
      path.join(directory, "app/widget.tsx"),
      "export default function Widget() { return <b>Widget</b> }"
    )
    writeRoute(
      directory,
      "widgets.mdx",
      'import Widget from "../widget.tsx"\n\n<Tip>Tip</Tip>\n\n<Widget />\n\n<Mapped />\n'
    )
    expect(check(directory)).toStrictEqual({ status: 0, findings: [] })
    writeRoute(directory, "widgets.mdx", "<Tipp />\n")
    expect(check(directory)).toMatchObject({
      status: 1,
      findings: [
        expect.objectContaining({
          file: "app/routes/widgets.mdx",
          message: expect.stringContaining('Did you mean "Tip"?'),
        }),
      ],
    })
  })

  it.each([
    ["tsx", 'import Widget from "./missing.tsx"\nexport default () => <Widget />', "missing.tsx"],
    ["mdx", 'import Widget from "./missing.tsx"\n\n<Widget />\n', "missing.tsx"],
    ["md", "![Missing](./missing.png)\n", "missing.png"],
  ])("rejects an unresolved relative page dependency (%s)", (extension, source, dependency) => {
    const directory = checkProject()
    writeRoute(directory, `dependencies.${extension}`, source)
    expect(check(directory)).toMatchObject({
      status: 1,
      findings: [
        expect.objectContaining({
          severity: "error",
          message: expect.stringContaining(dependency),
        }),
      ],
    })
  })

  it("makes broken links and public images errors without touching the configured build output", () => {
    const directory = checkProject()
    fs.mkdirSync(path.join(directory, "build/client"), { recursive: true })
    const marker = path.join(directory, "build/client/keep.txt")
    fs.writeFileSync(marker, "keep me")
    writeRoute(directory, "links.mdx", "[Missing](/gone/)\n\n![Missing](/gone.png)\n")
    const result = check(directory, "--links")
    expect(result).toMatchObject({
      status: 1,
      findings: [
        expect.objectContaining({
          rule: "links",
          message: expect.stringContaining("broken link /gone/"),
        }),
      ],
    })
    expect(JSON.stringify(result.findings)).toContain("broken link /gone.png")
    expect(fs.readFileSync(marker, "utf8")).toBe("keep me")
    expect(
      fs
        .readdirSync(path.join(directory, "node_modules/.ardo"))
        .filter((file) => file.startsWith("check-"))
    ).toStrictEqual([])
  })
})
