import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { listRouteFiles } from "./route-manifest"
import { scanRoutesSync } from "./routes-core"
import { generateContextSidebars, generateSidebar } from "./sidebar-index"
import { generateContextSectionIndexes } from "./sidebar-section-indexes"

let projectDir: string
let routesDir: string

beforeEach(async () => {
  projectDir = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "ardo-linked-")))
  routesDir = path.join(projectDir, "app/routes")
  await write("app/routes/guide/index.md", "---\ntitle: Guide\n---\n")
  await write("content/index.md", "---\ntitle: Shared\n---\n")
  await write("content/intro.md", "---\ntitle: Shared intro\n---\n")
  await write("content/deep/page.mdx", "---\ntitle: Deep page\n---\n")
  // Junctions need no extra rights on Windows; other systems create a plain folder link.
  await fs.symlink(path.join(projectDir, "content"), path.join(routesDir, "shared"), "junction")
})

afterEach(async () => {
  await fs.rm(projectDir, { force: true, recursive: true })
})

describe("linked route folders", () => {
  it("are scanned like real folders by the route scanner and the route manifest", async () => {
    const linked = ["shared/deep/page.mdx", "shared/index.md", "shared/intro.md"]

    expect(
      scanRoutesSync({ dir: routesDir, rootDir: routesDir })
        .map((route) => route.path)
        .sort()
    ).toStrictEqual(["/guide", "/shared", "/shared/deep/page", "/shared/intro"])
    await expect(listRouteFiles(routesDir)).resolves.toStrictEqual(
      ["guide/index.md", ...linked].map((file) => path.join(routesDir, file))
    )
  })

  it("are listed in the sidebar like real folders", async () => {
    const sidebars = await generateContextSidebars(routesDir)

    expect(sidebars.shared).toStrictEqual([
      expect.objectContaining({
        text: "Deep",
        items: [expect.objectContaining({ text: "Deep page", to: "/shared/deep/page" })],
      }),
      expect.objectContaining({ text: "Shared intro", to: "/shared/intro" }),
    ])
    expect(await generateSidebar(routesDir)).toContainEqual(
      expect.objectContaining({ text: "Shared", to: "/shared" })
    )
    await expect(generateContextSectionIndexes(routesDir)).resolves.toStrictEqual({
      guide: "/guide",
      shared: "/shared",
    })
  })

  it("fail with the link's name when a folder links back to a folder that contains it", async () => {
    const link = path.join(projectDir, "content/deep/loop")
    await fs.symlink(path.join(projectDir, "content"), link, "junction")
    const message = `The folder link "${path.join(routesDir, "shared/deep/loop")}"`

    expect(() => scanRoutesSync({ dir: routesDir, rootDir: routesDir })).toThrow(message)
    await expect(listRouteFiles(routesDir)).rejects.toThrow(message)
    await expect(generateSidebar(routesDir)).rejects.toThrow(message)
  })

  it("skip broken folder links", async () => {
    await fs.symlink(path.join(projectDir, "missing"), path.join(routesDir, "broken"), "junction")

    expect(scanRoutesSync({ dir: routesDir, rootDir: routesDir })).toHaveLength(4)
    await expect(listRouteFiles(routesDir)).resolves.toHaveLength(4)
  })
})

async function write(relativePath: string, content: string): Promise<void> {
  const filePath = path.join(projectDir, relativePath)
  await fs.mkdir(path.dirname(filePath), { recursive: true })
  await fs.writeFile(filePath, content, "utf8")
}
