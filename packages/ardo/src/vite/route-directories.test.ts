import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { isInsideLinkedDirectory } from "./route-directories"
import { listRouteFiles } from "./route-manifest"
import { scanRoutesSync } from "./routes-core"
import { generateContextSidebars, generateSidebar } from "./sidebar-index"
import { generateContextSectionIndexes } from "./sidebar-section-indexes"

let projectDir: string
let routesDir: string
let linkedFolder: string
let warn: ReturnType<typeof vi.spyOn>

beforeEach(async () => {
  projectDir = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "ardo-linked-")))
  routesDir = path.join(projectDir, "app/routes")
  linkedFolder = path.join(routesDir, "shared")
  await write("app/routes/guide/index.md", "---\ntitle: Guide\n---\n")
  await write("app/routes/guide/start.md", "---\ntitle: Start\n---\n")
  await write("content/index.md", "---\ntitle: Shared\n---\n")
  await write("content/intro.md", "---\ntitle: Shared intro\n---\n")
  // Junctions need no extra rights on Windows; other systems create a plain folder link.
  await fs.symlink(path.join(projectDir, "content"), linkedFolder, "junction")
  warn = vi.spyOn(console, "warn").mockImplementation(vi.fn())
})

afterEach(async () => {
  warn.mockRestore()
  await fs.rm(projectDir, { force: true, recursive: true })
})

describe("linked route folders", () => {
  it("are skipped with one warning that points to content sources", async () => {
    expect(
      scanRoutesSync({ dir: routesDir, rootDir: routesDir })
        .map((route) => route.path)
        .sort()
    ).toStrictEqual(["/guide", "/guide/start"])
    await expect(listRouteFiles(routesDir)).resolves.toStrictEqual(
      ["guide/index.md", "guide/start.md"].map((file) => path.join(routesDir, file))
    )
    expect(Object.keys(await generateContextSidebars(routesDir))).toStrictEqual(["guide"])
    expect(await generateSidebar(routesDir)).toStrictEqual([
      expect.objectContaining({ text: "Guide", to: "/guide" }),
    ])
    await expect(generateContextSectionIndexes(routesDir)).resolves.toStrictEqual({
      guide: "/guide",
    })

    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn).toHaveBeenCalledWith(expect.stringContaining(`linked folder "${linkedFolder}"`))
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("`content` source"))
  })

  it("are skipped as locale folders", async () => {
    const localeLink = path.join(routesDir, "fr")
    await write("content-fr/guide/page.md", "---\ntitle: Page\n---\n")
    await write("content-fr/guide/index.md", "---\ntitle: Guide\n---\n")
    await fs.symlink(path.join(projectDir, "content-fr"), localeLink, "junction")
    const options = { localeIds: ["fr"] }

    expect(await generateContextSidebars(routesDir, options)).toStrictEqual({})
    await expect(generateContextSectionIndexes(routesDir, options)).resolves.toStrictEqual({})
    expect(warn).toHaveBeenCalledWith(expect.stringContaining(`linked folder "${localeLink}"`))
  })

  it("contain files that file links and the watcher ignore", async () => {
    await fs.symlink(
      path.join(projectDir, "content/intro.md"),
      path.join(routesDir, "guide/linked.md")
    )

    expect(isInsideLinkedDirectory(path.join(linkedFolder, "intro.md"), routesDir)).toBe(true)
    expect(isInsideLinkedDirectory(path.join(linkedFolder, "a/b.md"), routesDir)).toBe(true)
    expect(isInsideLinkedDirectory(path.join(routesDir, "guide/linked.md"), routesDir)).toBe(false)
    expect(isInsideLinkedDirectory(path.join(routesDir, "guide/start.md"), routesDir)).toBe(false)
  })

  it("leave linked files as routes", async () => {
    await fs.symlink(
      path.join(projectDir, "content/intro.md"),
      path.join(routesDir, "guide/linked.md")
    )

    expect(
      scanRoutesSync({ dir: routesDir, rootDir: routesDir })
        .map((route) => route.path)
        .sort()
    ).toStrictEqual(["/guide", "/guide/linked", "/guide/start"])
    await expect(listRouteFiles(routesDir)).resolves.toContain(
      path.join(routesDir, "guide/linked.md")
    )
    const sidebars = await generateContextSidebars(routesDir)
    expect(sidebars.guide).toContainEqual(
      expect.objectContaining({ text: "Shared intro", to: "/guide/linked" })
    )
  })
})

async function write(relativePath: string, content: string): Promise<void> {
  const filePath = path.join(projectDir, relativePath)
  await fs.mkdir(path.dirname(filePath), { recursive: true })
  await fs.writeFile(filePath, content, "utf8")
}
