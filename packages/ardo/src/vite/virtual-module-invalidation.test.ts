/* eslint-disable @typescript-eslint/no-unsafe-type-assertion -- The dev server is a minimal stub. */
import type { ViteDevServer } from "vite"

import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { generateContextSidebars } from "./sidebar-index"
import { configureVirtualModuleInvalidation } from "./virtual-module-invalidation"

const SIDEBARS = "\0virtual:ardo/generated-sidebars"
const GUIDE_SIDEBAR = `${SIDEBARS}?section=guide`
const SEARCH = "\0virtual:ardo/search-index"

type WatchHandler = (changedPath: string) => void

let routesDir: string

beforeEach(async () => {
  routesDir = await fs.mkdtemp(path.join(os.tmpdir(), "ardo-virtual-invalidation-"))
  await writeRoute("guide/one.md", "---\ntitle: One\norder: 1\n---\n\nBody\n")
  await writeRoute("guide/two.md", "---\ntitle: Two\norder: 2\n---\n\nBody\n")
  await generateContextSidebars(routesDir)
})

afterEach(async () => {
  await fs.rm(routesDir, { force: true, recursive: true })
})

describe("configureVirtualModuleInvalidation", () => {
  it("keeps the sidebars and document for a body-only edit", async () => {
    const dev = createDevServer()
    await writeRoute("guide/one.md", "---\ntitle: One\norder: 1\n---\n\nA new body\n")

    dev.emit("change", page("guide/one.md"))

    expect(dev.reloads()).toBe(0)
    expect(dev.invalidated()).not.toContain(SIDEBARS)
    expect(dev.invalidated()).not.toContain(GUIDE_SIDEBAR)
    expect(dev.invalidated()).toContain(SEARCH)
  })

  it("drops the search records shared by the headings and text shards after an edit", async () => {
    const state = { routesDir, devSearchScan: { at: 0, records: Promise.resolve([]) } }
    const dev = createDevServer(state)
    await writeRoute("guide/one.md", "---\ntitle: One\norder: 1\n---\n\nA new body\n")

    dev.emit("change", page("guide/one.md"))

    expect(state.devSearchScan).toBeUndefined()
    expect(dev.invalidated()).toContain("\0virtual:ardo/search-headings")
  })

  it("reloads when frontmatter changes without invalidating the sidebars", async () => {
    const dev = createDevServer()
    await writeRoute(
      "guide/one.md",
      "---\ntitle: One\norder: 1\ndescription: Updated\n---\n\nBody\n"
    )

    dev.emit("change", page("guide/one.md"))

    expect(dev.reloads()).toBe(1)
    expect(dev.invalidated()).not.toContain(SIDEBARS)
    expect(dev.invalidated()).toContain(SEARCH)
  })

  it("invalidates the sidebars once when an edit changes their fields", async () => {
    const dev = createDevServer()
    await writeRoute("guide/one.md", "---\ntitle: Renamed\norder: 1\n---\n\nBody\n")

    dev.emit("change", page("guide/one.md"))

    await vi.waitFor(() => {
      expect(dev.reloads()).toBe(1)
    })
    expect(dev.invalidated().filter((id) => id === SIDEBARS)).toHaveLength(1)
    expect(dev.invalidated().filter((id) => id === GUIDE_SIDEBAR)).toHaveLength(1)
  })

  it("invalidates the sidebars when a page is added or removed", () => {
    const dev = createDevServer()

    dev.emit("add", page("guide/three.md"))
    dev.emit("unlink", page("guide/two.md"))

    expect(dev.reloads()).toBe(2)
    expect(dev.invalidated().filter((id) => id === SIDEBARS)).toHaveLength(2)
    expect(dev.invalidated().filter((id) => id === GUIDE_SIDEBAR)).toHaveLength(2)
  })

  it("ignores files in a linked folder, which route scans skip", async () => {
    const outside = await fs.mkdtemp(path.join(os.tmpdir(), "ardo-linked-content-"))
    try {
      await fs.writeFile(path.join(outside, "page.md"), "---\ntitle: Linked\n---\n")
      await fs.symlink(outside, page("shared"), "junction")
      const dev = createDevServer()

      dev.emit("add", page("shared/page.md"))
      dev.emit("change", page("shared/page.md"))
      dev.emit("unlink", page("shared/page.md"))

      expect(dev.reloads()).toBe(0)
      expect(dev.invalidated()).toStrictEqual([])
    } finally {
      await fs.rm(outside, { force: true, recursive: true })
    }
  })

  it("ignores files outside the routes or that are not Markdown", async () => {
    const dev = createDevServer()

    dev.emit("change", path.join(path.dirname(routesDir), "outside.md"))
    dev.emit("change", page("guide/page.tsx"))
    dev.emit("add", page("guide/image.png"))
    await new Promise((resolve) => {
      setTimeout(resolve, 20)
    })

    expect(dev.reloads()).toBe(0)
    expect(dev.invalidated()).toStrictEqual([])
  })
})

function createDevServer(
  state: Parameters<typeof configureVirtualModuleInvalidation>[1] = { routesDir }
): {
  emit: (event: string, changedPath: string) => void
  invalidated: () => string[]
  reloads: () => number
} {
  const handlers = new Map<string, WatchHandler>()
  const invalidated: string[] = []
  const send = vi.fn()
  const moduleGraph = {
    // A page of the guide loaded its section's sidebar module.
    idToModuleMap: new Map([[GUIDE_SIDEBAR, { id: GUIDE_SIDEBAR }]]),
    getModuleById(id: string) {
      return { id }
    },
    invalidateModule(module: { id: string }) {
      invalidated.push(module.id)
    },
  }
  const server = {
    environments: { ssr: { moduleGraph } },
    watcher: {
      add: vi.fn(),
      on(event: string, handler: WatchHandler) {
        handlers.set(event, handler)
      },
    },
    ws: { send },
  } as unknown as ViteDevServer
  configureVirtualModuleInvalidation(server, state)
  return {
    emit: (event, changedPath) => handlers.get(event)?.(changedPath),
    invalidated: () => invalidated,
    reloads: () => send.mock.calls.filter(([payload]) => payload.type === "full-reload").length,
  }
}

function page(relativePath: string): string {
  return path.join(routesDir, relativePath)
}

async function writeRoute(relativePath: string, content: string): Promise<void> {
  const filePath = page(relativePath)
  await fs.mkdir(path.dirname(filePath), { recursive: true })
  await fs.writeFile(filePath, content, "utf8")
}
