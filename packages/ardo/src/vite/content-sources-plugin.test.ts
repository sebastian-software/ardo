/* eslint-disable import/first -- vi.mock must be hoisted before importing the plugin under test. */
/* eslint-disable @typescript-eslint/no-unsafe-type-assertion -- Vite hook tests use minimal plugin and server stubs. */
import type { UserConfig, ViteDevServer } from "vite"

import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  materializeContentSourceFiles: vi.fn<(input: { filePaths: string[] }) => Promise<number>>(),
  materializeContentSources: vi.fn<() => Promise<number>>(),
}))

vi.mock("./content-sources", () => ({
  materializeContentSourceFiles: mocks.materializeContentSourceFiles,
  materializeContentSources: mocks.materializeContentSources,
}))

import { createContentSourcePlugin } from "./content-sources-plugin"

const { materializeContentSourceFiles, materializeContentSources } = mocks

type ContentSourcePluginHooks = {
  buildStart: (environment: string) => Promise<void>
  config: (userConfig: { root?: string }) => Promise<void>
  configureServer: (server: ViteDevServer) => void
}

type RawContentSourcePluginHooks = {
  buildStart: (this: { environment: { name: string } }) => Promise<void>
  config: (userConfig: UserConfig, env: { command: "build"; mode: string }) => Promise<void>
  configureServer: (server: ViteDevServer) => void
}

type WatchHandler = (changedPath: string) => void

beforeEach(() => {
  materializeContentSources.mockReset()
  materializeContentSources.mockResolvedValue(0)
  materializeContentSourceFiles.mockReset()
  materializeContentSourceFiles.mockResolvedValue(0)
})

describe("createContentSourcePlugin", () => {
  it("materializes once for a build whose environments start after config", async () => {
    const plugin = createTestPlugin()

    await plugin.config({ root: "/project" })
    await plugin.buildStart("client")
    await plugin.buildStart("ssr")

    expect(materializeContentSources).toHaveBeenCalledTimes(1)
  })

  it("materializes again when an environment starts another build", async () => {
    const plugin = createTestPlugin()

    await plugin.config({ root: "/project" })
    await plugin.buildStart("client")
    await plugin.buildStart("ssr")
    await plugin.buildStart("client")

    expect(materializeContentSources).toHaveBeenCalledTimes(2)
  })

  it("updates only the changed source file on an edit", async () => {
    const plugin = createTestPlugin()
    const handlers = watchHandlers(plugin)

    handlers.get("change")?.("/project/docs/one.md")
    handlers.get("change")?.("/project/docs/notes.txt")
    handlers.get("change")?.("/project/other/two.md")
    await waitForQueuedWork()

    expect(materializeContentSources).not.toHaveBeenCalled()
    expect(materializeContentSourceFiles).toHaveBeenCalledTimes(1)
    expect(materializeContentSourceFiles).toHaveBeenCalledWith(
      expect.objectContaining({ filePaths: ["/project/docs/one.md"] })
    )
  })

  it("serializes watcher runs and handles changes queued meanwhile in one run", async () => {
    const resolvers: Array<() => void> = []
    materializeContentSourceFiles.mockImplementation(async () =>
      createMaterializationPromise(resolvers)
    )
    const plugin = createTestPlugin()
    const handlers = watchHandlers(plugin)

    handlers.get("change")?.("/project/docs/one.md")
    await waitForQueuedWork()
    expect(materializeContentSourceFiles).toHaveBeenCalledTimes(1)

    handlers.get("add")?.("/project/docs/two.md")
    handlers.get("unlink")?.("/project/docs/three.md")
    await waitForQueuedWork()
    expect(materializeContentSourceFiles).toHaveBeenCalledTimes(1)

    resolvers[0]()
    await waitForQueuedWork()
    expect(materializeContentSourceFiles).toHaveBeenCalledTimes(2)
    expect(materializeContentSourceFiles).toHaveBeenLastCalledWith(
      expect.objectContaining({
        filePaths: ["/project/docs/two.md", "/project/docs/three.md"],
      })
    )

    resolvers[1]()
    await waitForQueuedWork()
    expect(materializeContentSourceFiles).toHaveBeenCalledTimes(2)
  })

  it("compares the whole target when a source folder is removed", async () => {
    const plugin = createTestPlugin()
    const handlers = watchHandlers(plugin)

    handlers.get("unlinkDir")?.("/project/docs/old")
    handlers.get("unlinkDir")?.("/project/elsewhere")
    await waitForQueuedWork()

    expect(materializeContentSources).toHaveBeenCalledTimes(1)
    expect(materializeContentSourceFiles).not.toHaveBeenCalled()
  })
})

function createTestPlugin(): ContentSourcePluginHooks {
  const plugin = createContentSourcePlugin([{ from: "docs", to: "external" }], {
    root: "/project",
    routesDirOption: undefined,
  }) as unknown as RawContentSourcePluginHooks

  return {
    async buildStart(environment) {
      await plugin.buildStart.call({ environment: { name: environment } })
    },
    async config(userConfig) {
      await plugin.config(userConfig, { command: "build", mode: "production" })
    },
    configureServer(server) {
      plugin.configureServer(server)
    },
  }
}

function watchHandlers(plugin: ContentSourcePluginHooks): Map<string, WatchHandler> {
  const handlers = new Map<string, WatchHandler>()
  plugin.configureServer(
    createTestServer((event, handler) => {
      handlers.set(event, handler)
    })
  )
  return handlers
}

function createTestServer(onWatch: (event: string, handler: WatchHandler) => void): ViteDevServer {
  return {
    config: { logger: { error: vi.fn() } },
    watcher: {
      add: vi.fn(),
      on: vi.fn((event: string, handler: WatchHandler) => {
        onWatch(event, handler)
      }),
    },
  } as unknown as ViteDevServer
}

async function waitForQueuedWork(): Promise<void> {
  await new Promise<void>((resolve) => {
    setTimeout(resolve, 0)
  })
}

async function createMaterializationPromise(resolvers: Array<() => void>): Promise<number> {
  return new Promise<number>((resolve) => {
    resolvers.push(() => {
      resolve(0)
    })
  })
}
