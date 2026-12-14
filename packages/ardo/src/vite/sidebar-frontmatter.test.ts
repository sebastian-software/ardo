import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { refreshSidebarFrontmatter } from "./sidebar-frontmatter"
import { generateContextSidebars } from "./sidebar-index"

let routesDir: string

beforeEach(async () => {
  routesDir = await fs.mkdtemp(path.join(os.tmpdir(), "ardo-sidebar-frontmatter-"))
  await writeRoute("guide/index.md", "---\ntitle: Guide\n---\n")
  await writeRoute("guide/one.md", "---\ntitle: One\norder: 1\n---\n\nBody\n")
  await writeRoute("guide/two.md", "---\ntitle: Two\norder: 2\n---\n\nBody\n")
})

afterEach(async () => {
  vi.restoreAllMocks()
  await fs.rm(routesDir, { force: true, recursive: true })
})

describe("sidebar frontmatter cache", () => {
  it("re-reads only the files that changed since the last generation", async () => {
    await generateContextSidebars(routesDir)
    await writeRoute("guide/two.md", "---\ntitle: Second\norder: 2\n---\n\nLonger body\n")
    const reads = vi.spyOn(fs, "readFile")

    const sidebars = await generateContextSidebars(routesDir)

    expect(reads.mock.calls.map(([filePath]) => filePath)).toStrictEqual([
      path.join(routesDir, "guide", "two.md"),
    ])
    expect(sidebars.guide).toContainEqual(expect.objectContaining({ text: "Second" }))
  })

  it("reports a body-only edit as no sidebar change", async () => {
    await generateContextSidebars(routesDir)
    await writeRoute("guide/one.md", "---\ntitle: One\norder: 1\n---\n\nA new body\n")

    expect(refreshSidebarFrontmatter(page("guide/one.md"), undefined)).toStrictEqual({
      metadata: false,
      sidebar: false,
    })
  })

  it.each([
    ["title", "---\ntitle: Renamed\norder: 1\n---\n\nBody\n"],
    ["order", "---\ntitle: One\norder: 3\n---\n\nBody\n"],
    ["sidebar", "---\ntitle: One\norder: 1\nsidebar: false\n---\n\nBody\n"],
    ["collapsed", "---\ntitle: One\norder: 1\ncollapsed: true\n---\n\nBody\n"],
  ])("reports a %s edit as a sidebar change", async (_field, content) => {
    await generateContextSidebars(routesDir)
    await writeRoute("guide/one.md", content)

    expect(refreshSidebarFrontmatter(page("guide/one.md"), undefined)).toStrictEqual({
      metadata: true,
      sidebar: true,
    })
  })

  it("compares sidebar labels and badges by value when checking for invalidation", async () => {
    const metadata = "---\ntitle: One\nsidebar:\n  label: First steps\n  badge: New\n---\n"
    await writeRoute("guide/one.md", metadata)
    await generateContextSidebars(routesDir)
    await writeRoute("guide/one.md", `${metadata}Changed body.`)
    expect(refreshSidebarFrontmatter(page("guide/one.md"), undefined)).toStrictEqual({
      metadata: false,
      sidebar: false,
    })
    await writeRoute("guide/one.md", metadata.replace("New", "Updated"))
    expect(refreshSidebarFrontmatter(page("guide/one.md"), undefined)).toStrictEqual({
      metadata: true,
      sidebar: true,
    })
  })

  it("reports a file it has not read, or one that is gone, as a change", async () => {
    await writeRoute("guide/three.md", "---\ntitle: Three\n---\n")

    expect(refreshSidebarFrontmatter(page("guide/three.md"), undefined)).toStrictEqual({
      metadata: true,
      sidebar: true,
    })
    expect(refreshSidebarFrontmatter(page("guide/missing.md"), undefined)).toStrictEqual({
      metadata: true,
      sidebar: true,
    })
  })
})

function page(relativePath: string): string {
  return path.join(routesDir, relativePath)
}

async function writeRoute(relativePath: string, content: string): Promise<void> {
  const filePath = page(relativePath)
  await fs.mkdir(path.dirname(filePath), { recursive: true })
  await fs.writeFile(filePath, content, "utf8")
}
