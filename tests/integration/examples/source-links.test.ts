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

function project() {
  const directory = createTestProject()
  directories.push(directory)
  return directory
}

function write(directory: string, file: string, content: string) {
  const target = path.join(directory, file)
  fs.mkdirSync(path.dirname(target), { recursive: true })
  fs.writeFileSync(target, content)
}

function build(directory: string) {
  const result = spawnSync("pnpm", ["--config.verifyDepsBeforeRun=false", "build"], {
    cwd: directory,
    env: { ...process.env, CI: "true" },
    encoding: "utf8",
    timeout: 120_000,
  })
  if (result.error != null) throw result.error
  return { status: result.status, output: `${result.stdout}\n${result.stderr}` }
}

function outputFile(directory: string, file: string) {
  return fs.readFileSync(path.join(directory, "build/client", file), "utf8")
}

function linkedRoutes(directory: string) {
  write(directory, "canonical/start.md", "# Start\n\n[Other](./other.md)\n")
  write(directory, "canonical/other.md", "# Other\n")
  write(
    directory,
    "app/routes/guide/links.md",
    `# Links

[Markdown spelling](./getting-started.md)
[MDX spelling][start]
[Folder index](../api/index.md)
[Escaped path](./caf%C3%A9%20guide.md)

[start]: ./getting-started.mdx?mode=1#project-structure "Start here"
`
  )
  write(directory, "app/routes/guide/café guide.mdx", "# Café guide\n")
  write(
    directory,
    "openapi.yaml",
    `openapi: 3.1.0
info:
  title: Pets API
paths:
  /pets:
    post:
      tags: [Pets]
      operationId: createPet
      summary: Add a pet to the collection.
      responses:
        '200':
          description: OK
`
  )
}

function configure(directory: string, trailingSlash: boolean | undefined) {
  write(
    directory,
    "ardo.config.ts",
    `
import { defineArdoConfig } from "ardo/config"
export default defineArdoConfig({
  title: "Ardo Basic Example",
  openapi: { spec: "./openapi.yaml" },
  content: [
    { from: "canonical/start.md", to: "manual/start" },
    { from: "canonical/other.md", to: "manual/other" },
  ],
  ${trailingSlash == null ? "" : `trailingSlash: ${trailingSlash},`}
})
`
  )
}

function expectedMarkdownLinks(slash: string) {
  return [
    `href="/guide/getting-started${slash}">Markdown spelling</a>`,
    `title="Start here" href="/guide/getting-started${slash}?mode=1#project-structure">MDX spelling</a>`,
    `href="/api${slash}">Folder index</a>`,
    `href="/guide/caf%C3%A9%20guide${slash}">Escaped path</a>`,
  ]
}

describe("Markdown source links and OpenAPI navigation", () => {
  it.each([
    { trailingSlash: undefined, slash: "/" },
    { trailingSlash: true, slash: "/" },
    { trailingSlash: false, slash: "" },
  ])("renders route links with trailingSlash $trailingSlash", ({ trailingSlash, slash }) => {
    const directory = project()
    configure(directory, trailingSlash)
    linkedRoutes(directory)
    const result = build(directory)
    expect(result.status, result.output).toBe(0)
    expect(result.output).not.toContain("broken internal link")
    const links = outputFile(directory, "guide/links/index.html")
    for (const anchor of expectedMarkdownLinks(slash)) expect(links).toContain(anchor)

    expect(outputFile(directory, "manual/start/index.html")).toContain(
      `href="/manual/other${slash}">Other</a>`
    )
    expect(outputFile(directory, "manual/start.md")).toContain("](</manual/other.md>)")

    const operation = `/api/pets/createpet${slash}`
    expect(outputFile(directory, "api/index.html")).toContain(
      `href="${operation}"><code>POST /pets</code></a>`
    )
    expect(outputFile(directory, "api/pets/createpet/index.html")).toContain("POST /pets")
    expect(outputFile(directory, "api.md")).toContain(
      "](</api/pets/createpet.md>): Add a pet to the collection."
    )
    expect(outputFile(directory, "llms-full.txt")).toContain("](</api/pets/createpet.md>)")
    expect(outputFile(directory, "guide/links.md")).toContain("](</guide/getting-started.md>)")
  })

  it("renders file links and the OpenAPI index in the dev server", async () => {
    const directory = project()
    configure(directory, true)
    linkedRoutes(directory)
    await assertDevSSR(directory, {
      pages: [
        { pathname: "/guide/links/", contains: expectedMarkdownLinks("/") },
        {
          pathname: "/api/",
          contains: ['href="/api/pets/createpet/"><code>POST /pets</code></a>'],
        },
      ],
    })
  })

  it("resolves source links across locales under a version and deployment base", () => {
    const directory = project()
    fs.rmSync(path.join(directory, "app/routes"), { recursive: true })
    write(directory, "app/root.tsx", 'export { ArdoOutlet as default } from "ardo/runtime"\n')
    write(
      directory,
      "ardo.config.ts",
      `
import { defineArdoConfig } from "ardo/config"
export default defineArdoConfig({
  title: "Localized test",
  base: "/manual/",
  linkCheck: { exclude: ["/manual/**/external.md", "**/additional.md"] },
  trailingSlash: true,
  i18n: { defaultLocale: "en", locales: [{ id: "en" }, { id: "de" }] },
  versioning: { current: "v1", versions: [{ id: "v1", path: "/v1/" }], directories: ["guide"] },
})
`
    )
    write(directory, "app/routes/en/guide/$id.md", "# Skipped\n")
    for (const locale of ["en", "de"]) {
      write(directory, `app/routes/${locale}/home.md`, `# ${locale} home\n`)
      write(directory, `app/routes/${locale}/guide/start.mdx`, `# ${locale} start\n`)
      write(
        directory,
        `app/routes/${locale}/guide/links.md`,
        `# ${locale} links

[Local](./start.md) [German](../../de/guide/start.mdx)
[Excluded](./external.md#item) [Also excluded](./additional.md)
`
      )
    }
    const result = build(directory)
    expect(result.status, result.output).toBe(0)
    const html = outputFile(directory, "v1/en/guide/links/index.html")
    expect(html).toContain('href="/manual/v1/en/guide/start/">Local</a>')
    expect(html).toContain('href="/manual/v1/de/guide/start/">German</a>')
    const markdown = outputFile(directory, "v1/en/guide/links.md")
    expect(markdown).toContain("[Local](</manual/v1/en/guide/start.md>)")
    expect(markdown).toContain("[German](</manual/v1/de/guide/start.md>)")
  })

  it("fails a CI build at the authored Markdown coordinates and reports TSX source files", () => {
    const directory = project()
    write(
      directory,
      "app/routes/guide/links.md",
      `# Links

A paragraph.

See [missing](/guide/nope) and [anchor](./getting-started.md#missing).

[Missing source](./raw.md)
`
    )
    write(directory, "public/guide/raw.md", "An asset, not a route.\n")
    write(
      directory,
      "app/routes/other.tsx",
      `export default function Page() {
  return <a href="/missing-from-tsx/">Missing</a>
}
`
    )
    const result = build(directory)
    expect(result.status, result.output).toBe(1)
    expect(result.output).toContain("app/routes/guide/links.md:5:5 broken link /guide/nope")
    expect(result.output).toContain(
      "app/routes/guide/links.md:5:32 missing anchor ./getting-started.md#missing"
    )
    expect(result.output).toContain(
      "app/routes/guide/links.md:7:1 unresolved Markdown file link ./raw.md"
    )
    expect(result.output).toContain("app/routes/other.tsx broken link /missing-from-tsx/")
  })
})
