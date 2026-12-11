import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { materializeContentSourceFiles, materializeContentSources } from "./content-sources"
import { scanRouteManifest } from "./route-manifest"

let rootDir: string
let routesDir: string

beforeEach(async () => {
  rootDir = await fs.mkdtemp(path.join(os.tmpdir(), "ardo-content-sources-"))
  routesDir = path.join(rootDir, "app", "routes")
  await fs.mkdir(routesDir, { recursive: true })
})

afterEach(async () => {
  await fs.rm(rootDir, { force: true, recursive: true })
})

describe("content source mapping", () => {
  it("materializes external markdown into generated route files with default metadata", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {
      // Suppress expected generation output in this test.
    })
    await writeSource(
      "adr/0001-use-github-pages.md",
      `# Use GitHub Pages

Keep ADRs next to the code.
`
    )

    await materializeContentSources({
      root: rootDir,
      routesDir,
      sources: [{ from: "adr", to: "decisions" }],
    })

    const generated = await fs.readFile(
      path.join(routesDir, "decisions", "0001-use-github-pages.md"),
      "utf8"
    )
    expect(generated).toContain('title: "Use GitHub Pages"')
    expect(generated).toContain("order: 1")

    const entries = await scanRouteManifest(routesDir)
    expect(entries).toContainEqual(
      expect.objectContaining({
        metadata: expect.objectContaining({
          order: 1,
          publicPath: "/decisions/0001-use-github-pages",
          routePath: "/decisions/0001-use-github-pages",
          sourcePath: "decisions/0001-use-github-pages.md",
          title: "Use GitHub Pages",
        }),
      })
    )
    log.mockRestore()
  })

  it("preserves existing frontmatter and lets source hooks override metadata", async () => {
    await writeSource(
      "root/CHANGELOG.md",
      `---
title: Changelog
---

# Releases
`
    )

    await materializeContentSources({
      root: rootDir,
      routesDir,
      sources: [
        {
          from: "root/CHANGELOG.md",
          to: "changelog",
          frontmatter: (file) => ({
            description: `Copied from ${file.relativePath}`,
            order: 10,
          }),
        },
      ],
    })

    const generated = await fs.readFile(path.join(routesDir, "changelog", "index.md"), "utf8")
    expect(generated).toContain('title: "Changelog"')
    expect(generated).toContain('description: "Copied from CHANGELOG.md"')
    expect(generated).toContain("order: 10")
  })

  it("keeps object, number-list, and nested frontmatter values from the source", async () => {
    await writeSource(
      "root/README.md",
      `---
title: Home
hero:
  name: Ardo
  actions:
    - text: Start
      link: /guide
nums: [1, 2]
tags: [a, b]
empty: null
---

# Home
`
    )

    await materializeContentSources({
      root: rootDir,
      routesDir,
      sources: [
        {
          from: "root/README.md",
          to: "home",
          frontmatter: () => ({ features: [{ title: "Fast" }] }),
        },
      ],
    })

    const generated = await fs.readFile(path.join(routesDir, "home", "index.md"), "utf8")
    expect(generated.split("---\n")[1]).toBe(
      [
        "editLink: false",
        "lastUpdated: false",
        'title: "Home"',
        "hero:",
        '  name: "Ardo"',
        "  actions:",
        '    - text: "Start"',
        '      link: "/guide"',
        "nums:",
        "  - 1",
        "  - 2",
        "tags:",
        '  - "a"',
        '  - "b"',
        "empty: null",
        "features:",
        '  - title: "Fast"',
        "",
      ].join("\n")
    )
    const [entry] = await scanRouteManifest(routesDir)
    expect(entry.frontmatter).toMatchObject({
      hero: { name: "Ardo", actions: [{ text: "Start", link: "/guide" }] },
      title: "Home",
    })
  })

  it("uses native visible heading text for defaults while preserving the source body", async () => {
    const source =
      "```md\n# Example inside a fence\n```\n\nNative *Title*\n==============\n\nBody.\n"
    await writeSource("notes/01-native.md", source)
    await materializeContentSources({
      root: rootDir,
      routesDir,
      sources: [{ from: "notes", to: "notes" }],
    })
    const generated = await fs.readFile(path.join(routesDir, "notes", "01-native.md"), "utf8")
    expect(generated).toContain('title: "Native Title"')
    expect(generated.endsWith(source)).toBe(true)
  })

  it("refuses to replace handwritten target directories", async () => {
    await writeSource("adr/0001-safe.md", "# Safe\n")
    await fs.mkdir(path.join(routesDir, "decisions"), { recursive: true })
    await fs.writeFile(path.join(routesDir, "decisions", "index.md"), "# Handwritten\n")

    await expect(
      materializeContentSources({
        root: rootDir,
        routesDir,
        sources: [{ from: "adr", to: "decisions" }],
      })
    ).rejects.toThrow("Refusing to delete")
  })
})

describe("content source updates", () => {
  const sources = [{ from: "adr", to: "decisions" }]

  beforeEach(async () => {
    vi.spyOn(console, "log").mockImplementation(() => {
      // Suppress expected generation output in these tests.
    })
    await writeSource("adr/0001-one.md", "# One\n")
    await writeSource("adr/0002-two.md", "# Two\n")
    await writeSource("adr/nested/0003-three.md", "# Three\n")
    await materializeContentSources({ root: rootDir, routesDir, sources })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("writes nothing and keeps the target when no source changed", async () => {
    const writes = vi.spyOn(fs, "writeFile")
    const removals = vi.spyOn(fs, "rm")

    await expect(materializeContentSources({ root: rootDir, routesDir, sources })).resolves.toBe(3)

    expect(writes).not.toHaveBeenCalled()
    expect(removals).not.toHaveBeenCalled()
  })

  it("rewrites only the route of an edited file", async () => {
    await writeSource("adr/0002-two.md", "# Two\n\nEdited body.\n")
    const writes = vi.spyOn(fs, "writeFile")

    await expect(
      materializeContentSourceFiles({
        filePaths: [path.join(rootDir, "adr", "0002-two.md")],
        root: rootDir,
        routesDir,
        sources,
      })
    ).resolves.toBe(1)

    expect(writes.mock.calls.map(([filePath]) => filePath)).toStrictEqual([
      path.join(routesDir, "decisions", "0002-two.md"),
    ])
    await expect(
      fs.readFile(path.join(routesDir, "decisions", "0002-two.md"), "utf8")
    ).resolves.toContain("Edited body.")
  })

  it("skips the write when an edit leaves the route unchanged", async () => {
    const writes = vi.spyOn(fs, "writeFile")

    await expect(
      materializeContentSourceFiles({
        filePaths: [path.join(rootDir, "adr", "0001-one.md"), path.join(rootDir, "elsewhere.md")],
        root: rootDir,
        routesDir,
        sources,
      })
    ).resolves.toBe(0)

    expect(writes).not.toHaveBeenCalled()
  })

  it("adds and removes single routes, and the folders they leave empty", async () => {
    await writeSource("adr/0004-four.md", "# Four\n")
    await fs.rm(path.join(rootDir, "adr", "nested"), { recursive: true })

    await materializeContentSourceFiles({
      filePaths: [
        path.join(rootDir, "adr", "0004-four.md"),
        path.join(rootDir, "adr", "nested", "0003-three.md"),
      ],
      root: rootDir,
      routesDir,
      sources,
    })

    await expect(fs.readdir(path.join(routesDir, "decisions"))).resolves.toStrictEqual(
      expect.arrayContaining([".ardo-generated", "0001-one.md", "0002-two.md", "0004-four.md"])
    )
    await expect(fs.access(path.join(routesDir, "decisions", "nested"))).rejects.toThrow("ENOENT")
  })

  it("removes routes of deleted sources on a full run", async () => {
    await fs.rm(path.join(rootDir, "adr", "nested"), { recursive: true })
    await fs.writeFile(path.join(routesDir, "decisions", "stale.md"), "# Stale\n")

    await expect(materializeContentSources({ root: rootDir, routesDir, sources })).resolves.toBe(2)

    await expect(fs.readdir(path.join(routesDir, "decisions"))).resolves.toStrictEqual([
      ".ardo-generated",
      "0001-one.md",
      "0002-two.md",
    ])
  })
})

async function writeSource(relativePath: string, content: string): Promise<void> {
  const filePath = path.join(rootDir, relativePath)
  await fs.mkdir(path.dirname(filePath), { recursive: true })
  await fs.writeFile(filePath, content, "utf8")
}
