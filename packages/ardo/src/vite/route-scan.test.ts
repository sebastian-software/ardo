import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import type * as RouteManifest from "./route-manifest"

import { ardoPlugin } from "./plugin"

const { scanRouteManifest } = vi.hoisted(() => ({
  scanRouteManifest: vi.fn<typeof RouteManifest.scanRouteManifest>(),
}))

vi.mock("./route-manifest", async (importOriginal) => {
  const actual = await importOriginal<typeof RouteManifest>()
  scanRouteManifest.mockImplementation(actual.scanRouteManifest)
  return { ...actual, scanRouteManifest }
})

let root: string

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), "ardo-route-scan-"))
  for (const [locale, title] of [
    ["en", "Getting started"],
    ["de", "Erste Schritte"],
  ]) {
    const dir = path.join(root, "app/routes", locale)
    await fs.mkdir(dir, { recursive: true })
    await fs.writeFile(path.join(dir, "start.md"), `---\ntitle: ${title}\n---\n\nInstall Ardo.`)
  }
})

afterEach(async () => {
  vi.restoreAllMocks()
  scanRouteManifest.mockClear()
  await fs.rm(root, { force: true, recursive: true })
})

type Context = { environment: { name: string; config: { consumer: "client" | "server" } } }

type MainPluginHooks = {
  configResolved: (config: {
    base: string
    build: { ssr: boolean }
    command: string
    root: string
  }) => void
  buildStart: (this: Context) => void
  load: (this: Context, id: string) => Promise<string | undefined>
  generateBundle: (this: Context & { emitFile: unknown; warn: unknown }) => Promise<void>
}

const client: Context = { environment: { name: "client", config: { consumer: "client" } } }
const server: Context = { environment: { name: "ssr", config: { consumer: "server" } } }

it("scans the routes once per build and keeps search out of the server render", async () => {
  vi.spyOn(console, "log").mockImplementation(vi.fn())
  const plugin = mainPlugin({
    title: "Docs",
    i18n: { defaultLocale: "en", locales: [{ id: "en" }, { id: "de" }] },
  })
  plugin.configResolved({ base: "/", build: { ssr: false }, command: "build", root })

  plugin.buildStart.call(client)
  expect(await plugin.load.call(client, "\0virtual:ardo/search-loaders")).toContain(
    '"de": () => import("virtual:ardo/search-headings?locale=de")'
  )
  const german = await plugin.load.call(client, "\0virtual:ardo/search-index?locale=de")
  const english = await plugin.load.call(client, "\0virtual:ardo/search-index?locale=en")
  const emitFile = vi.fn()
  await plugin.generateBundle.call({ ...client, emitFile, warn: vi.fn() })

  expect(german).toContain("Erste Schritte")
  expect(german).not.toContain("Getting started")
  expect(english).toContain("Getting started")
  expect(emitFile).toHaveBeenCalledWith(expect.objectContaining({ fileName: "llms.txt" }))
  expect(scanRouteManifest).toHaveBeenCalledTimes(1)

  plugin.buildStart.call(server)
  const serverLoaders = await plugin.load.call(server, "\0virtual:ardo/search-loaders")

  expect(serverLoaders).not.toContain("import(")
  expect(serverLoaders).toContain('"de": () => Promise.reject(')
  expect(scanRouteManifest).toHaveBeenCalledTimes(1)
})

it("scans the routes again for the next build", async () => {
  const plugin = mainPlugin({ title: "Docs" })
  plugin.configResolved({ base: "/", build: { ssr: false }, command: "build", root })

  for (const _build of [1, 2]) {
    plugin.buildStart.call(client)
    await plugin.load.call(client, "\0virtual:ardo/search-index")
    await plugin.load.call(client, "\0virtual:ardo/search-index")
  }

  expect(scanRouteManifest).toHaveBeenCalledTimes(2)
})

function mainPlugin(options: Parameters<typeof ardoPlugin>[0]): MainPluginHooks {
  const plugin = ardoPlugin(options).find((entry) => entry.name === "ardo")
  if (plugin == null) throw new TypeError("Main Ardo plugin not found")
  return plugin as unknown as MainPluginHooks
}
