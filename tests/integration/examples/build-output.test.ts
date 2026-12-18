import { execFileSync, spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { afterEach, describe, expect, it } from "vitest"

import { assertPreviewSSR } from "./dev-server"
import { createTestProject } from "./project"

const directories: string[] = []
afterEach(() => {
  for (const directory of directories.splice(0))
    fs.rmSync(directory, { recursive: true, force: true })
})

function project(): string {
  const directory = fs.realpathSync(createTestProject())
  directories.push(directory)
  return directory
}

function build(directory: string, args: string[] = []): string {
  return execFileSync(
    "pnpm",
    ["--config.verifyDepsBeforeRun=false", "exec", "ardo", "build", ...args],
    {
      cwd: directory,
      encoding: "utf8",
      stdio: "pipe",
      timeout: 120_000,
    }
  )
}

function configure(directory: string, options: Record<string, unknown>): void {
  fs.writeFileSync(
    path.join(directory, "ardo.config.ts"),
    `import { defineArdoConfig } from "ardo/config";
export default defineArdoConfig(${JSON.stringify({ title: "Output regression", ...options })});
`
  )
}

describe("real CLI build output and preview", () => {
  it("builds JSX-wrapped documentation links and clean search text without siteUrl", () => {
    const directory = project()
    fs.writeFileSync(
      path.join(directory, "app/routes/guide/rendering.mdx"),
      [
        "---",
        "title: Rendering guide",
        "---",
        "",
        'export const handle = { layout: "bare", chrome: false };',
        "",
        '<section data-note="internal-prop-only">',
        "",
        "## Rendered section",
        "",
        "For untrusted Markdown, enable sanitize.",
        "",
        "[Start](/guide/getting-started/)",
        "",
        "</section>",
      ].join("\n")
    )
    const report = build(directory)
    expect(report.match(/Set siteUrl to your published origin/gu)).toHaveLength(1)
    const client = path.join(directory, "build/client")
    const html = fs.readFileSync(path.join(client, "guide/rendering/index.html"), "utf8")
    expect(html).toContain('rel="alternate" type="text/markdown" href="/guide/rendering.md"')
    expect(html).toContain('aria-label="Link to section: Rendered section"')
    const markdown = fs.readFileSync(path.join(client, "guide/rendering.md"), "utf8")
    expect(markdown).toContain("## Rendered section")
    expect(markdown).not.toContain("Link to section:")
    expect(markdown).not.toContain("ardo-heading-anchor")
    const home = fs.readFileSync(path.join(client, "index.html"), "utf8")
    expect(home).not.toContain('type="text/markdown"')
    const full = fs.readFileSync(path.join(client, "llms-full.txt"), "utf8")
    expect(full).toContain("[Start](</guide/getting-started.md>)")
    expect(full).toContain("For untrusted Markdown, enable sanitize.")
    const chunks = fs
      .readdirSync(path.join(client, "assets"))
      .filter((file) => /^search-(?:headings|text_shard_\d+)-.*\.js$/u.test(file))
    expect(chunks.filter((file) => file.startsWith("search-headings-"))).toHaveLength(1)
    const read = (file: string) => fs.readFileSync(path.join(client, "assets", file), "utf8")
    const headings = read(chunks.find((file) => file.startsWith("search-headings-"))!)
    expect(headings).toContain("Rendered section")
    expect(headings).not.toContain("For untrusted Markdown, enable sanitize.")
    const search = chunks.map((file) => read(file)).join("\n")
    expect(search).toContain("For untrusted Markdown, enable sanitize.")
    expect(search).not.toContain("Link to section:")
    expect(search).not.toContain("ardo-heading-anchor")
    expect(search).not.toContain("internal-prop-only")
    expect(search).not.toContain("export const handle")
  })

  it("omits generated heading IDs and links when Markdown anchors are disabled", () => {
    const directory = project()
    configure(directory, { markdown: { anchor: false }, linkCheck: { enabled: false } })
    fs.writeFileSync(
      path.join(directory, "app/routes/guide/anchor-test.md"),
      "# Anchor test\n\n## Section\n\n### Subsection\n\n#### Details\n"
    )
    build(directory)
    const html = fs.readFileSync(
      path.join(directory, "build/client/guide/anchor-test/index.html"),
      "utf8"
    )
    expect(html).toContain("<h2>Section</h2>")
    expect(html).toContain("<h3>Subsection</h3>")
    expect(html).toContain("<h4>Details</h4>")
    expect(html).not.toContain("ardo-heading-anchor")
  })

  it("preserves explicit output files and still cleans the default build", () => {
    const directory = project()
    build(directory)
    const clientSentinel = path.join(directory, "build/client/retained.txt")
    const serverSentinel = path.join(directory, "build/server/retained.txt")
    fs.writeFileSync(clientSentinel, "client-owned")
    fs.writeFileSync(serverSentinel, "server-owned")
    build(directory, ["--no-emptyOutDir"])
    expect(fs.readFileSync(clientSentinel, "utf8")).toBe("client-owned")
    expect(fs.readFileSync(serverSentinel, "utf8")).toBe("server-owned")

    fs.writeFileSync(
      path.join(directory, "vite.config.ts"),
      `import { defineConfig } from "ardo/vite";
export default defineConfig({ environments: {
  client: { build: { emptyOutDir: false } }, ssr: { build: { emptyOutDir: true } }
} });
`
    )
    build(directory, ["--no-emptyOutDir"])
    expect(fs.existsSync(clientSentinel)).toBe(true)
    expect(fs.existsSync(serverSentinel)).toBe(false)
    fs.rmSync(path.join(directory, "vite.config.ts"))
    build(directory)
    expect(fs.existsSync(clientSentinel)).toBe(false)
    expect(fs.existsSync(serverSentinel)).toBe(false)
  })

  it.each([false, true])(
    "previews a versioned home with locale=%s and no root redirect",
    async (localized) => {
      const directory = project()
      if (localized) {
        const original = path.join(directory, "app/routes")
        const saved = path.join(directory, "app/localized-routes")
        fs.renameSync(original, saved)
        fs.mkdirSync(original)
        fs.renameSync(saved, path.join(original, "en"))
        const localizedHome = path.join(original, "en/home.tsx")
        fs.writeFileSync(
          localizedHome,
          fs
            .readFileSync(localizedHome, "utf8")
            .replace('"../Counter"', '"../../Counter"')
            .replaceAll('to: "/guide/', 'to: "/en/guide/')
        )
      }
      // Legacy Vite output settings must not override Ardo's configured build directory in preview.
      fs.writeFileSync(
        path.join(directory, "vite.config.ts"),
        `import { defineConfig } from "ardo/vite";
export default defineConfig({ build: { outDir: "legacy-dist" } });
`
      )
      configure(directory, {
        base: "/project/",
        outDir: "release/docs",
        versioning: { current: "v6", versions: [{ id: "v6", path: "/v6/" }], rootRedirect: false },
        ...(localized
          ? {
              i18n: { defaultLocale: "en", locales: [{ id: "en" }] },
              // This fixture deliberately omits the version root listed in versions.json.
              linkCheck: { exclude: ["/project/v6/"] },
            }
          : {}),
      })
      build(directory)
      const client = path.join(directory, "release/docs/client")
      const home = path.join(client, "v6", localized ? "en" : "", "index.html")
      expect(fs.existsSync(path.join(directory, "build/client"))).toBe(false)
      expect(fs.existsSync(path.join(client, "index.html"))).toBe(false)
      expect(fs.existsSync(home)).toBe(true)
      const assetSentinel = path.join(client, "v6/assets/retained.txt")
      fs.writeFileSync(assetSentinel, "version-owned")
      build(directory, ["--no-emptyOutDir"])
      expect(fs.readFileSync(assetSentinel, "utf8")).toBe("version-owned")
      await assertPreviewSSR(directory, `/project/v6/${localized ? "en/" : ""}`)
      if (!localized) {
        await assertPreviewSSR(directory, "/project/v6/", [
          "--outDir",
          "release/docs/client/v6",
          "--base",
          "/project/v6/",
        ])
      }
      const rootPage = fs.readFileSync(home)
      fs.rmSync(home)
      fs.writeFileSync(path.join(client, "index.html"), rootPage)
      await assertPreviewSSR(directory, "/project/")
      fs.rmSync(path.join(client, "index.html"))

      fs.mkdirSync(path.join(client, "unrelated"))
      fs.writeFileSync(path.join(client, "unrelated/index.html"), "unrelated document")
      const missingHome = spawnSync(
        "pnpm",
        ["--config.verifyDepsBeforeRun=false", "exec", "ardo", "preview"],
        {
          cwd: directory,
          encoding: "utf8",
          timeout: 15_000,
        }
      )
      expect(missingHome.status).toBe(1)
      expect(missingHome.stderr).toContain(
        `No index.html found for the configured home page at ${home}`
      )
    }
  )
})
