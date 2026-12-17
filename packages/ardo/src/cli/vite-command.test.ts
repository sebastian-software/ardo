import type { createServer, UserConfig } from "vite"
import { describe, expect, it, vi } from "vitest"

import { buildFailure, quietPluginTimings } from "./build-failure"
import { runViteCommand } from "./vite-command"

describe("ardo dev", () => {
  it("closes the dev server when it cannot listen, so the process can exit", async () => {
    const close = vi.fn(() => Promise.resolve())
    const server = {
      listen: vi.fn(async () => {
        throw new Error("Port 4320 is already in use")
      }),
      close,
    }
    const createDevServer = vi.fn(async () => server) as unknown as typeof createServer

    await expect(
      runViteCommand("dev", ["--port", "4320", "--strictPort"], {
        cwd: "/work",
        prepareProjectConfig: () => "/work/node_modules/.ardo/vite.config.mjs",
        createServer: createDevServer,
      })
    ).rejects.toThrow("Port 4320 is already in use")
    expect(close).toHaveBeenCalledOnce()
  })
})

describe("ardo build", () => {
  it("reports plugin errors without Rolldown's stack frames", () => {
    const cause = Object.assign(
      new Error('[ardo] Undeclared application dependency "minisearch".'),
      { code: "PLUGIN_ERROR", plugin: "ardo:project-boundary", hook: "resolveId" }
    )
    const other = Object.assign(new Error("Unexpected token"), { plugin: "vite:css" })
    const aggregate = Object.assign(
      new Error(
        "Build failed with 2 errors:\n\n[plugin ardo:project-boundary]\nError: [ardo] Undeclared\n    at ProjectPackages.checkFile (file:///ardo/dist/vite/index.js:1:1)"
      ),
      { errors: [cause, other] }
    )

    const failure = buildFailure(aggregate, "/work")

    expect(failure).toBeInstanceOf(Error)
    expect((failure as Error).message).toBe(
      '[ardo] Undeclared application dependency "minisearch".\n[plugin vite:css] Unexpected token'
    )
    expect((failure as Error).cause).toBe(aggregate)
  })

  it("keeps the file and position of a plugin error, and tells files apart", () => {
    const located = Object.assign(new Error("Invalid page"), {
      plugin: "example-check",
      id: "/work/app/root.tsx",
      loc: { file: "/work/app/root.tsx", line: 1, column: 10 },
      frame: '1: import { c as _c } from "react/compiler-runtime";\n             ^',
    })
    const first = Object.assign(new Error("Invalid page"), {
      plugin: "example-check",
      id: "/work/app/routes/index.tsx",
    })
    const second = Object.assign(new Error("Invalid page"), {
      plugin: "example-check",
      id: "/work/app/routes/about.tsx",
    })
    const aggregate = Object.assign(new Error("Build failed with 4 errors"), {
      errors: [located, first, second, first],
    })

    expect((buildFailure(aggregate, "/work") as Error).message).toBe(
      [
        "app/root.tsx:1:11 [plugin example-check] Invalid page",
        '1: import { c as _c } from "react/compiler-runtime";',
        "             ^",
        "app/routes/index.tsx [plugin example-check] Invalid page",
        "app/routes/about.tsx [plugin example-check] Invalid page",
      ].join("\n")
    )
  })

  it("reports a content error at its source line, also outside an aggregate", () => {
    const error = Object.assign(new Error("nesting too deep: maximum depth is 100"), {
      loc: { file: "/work/app/routes/deep.md", line: 3, column: 0 },
      frame: "3 | > > >\n  | ^",
    })

    expect((buildFailure(error, "/work") as Error).message).toBe(
      "app/routes/deep.md:3:1 nesting too deep: maximum depth is 100\n3 | > > >\n  | ^"
    )
  })

  it("keeps an error that is not an aggregate of build errors", () => {
    const error = new Error("render failed")
    expect(buildFailure(error, "/work")).toBe(error)
  })

  it("turns off Rolldown's plugin timings unless the project sets them", () => {
    const plugin = quietPluginTimings()
    const config = plugin.config as (config: UserConfig) => UserConfig | undefined

    expect(config({})).toStrictEqual({
      build: { rolldownOptions: { checks: { pluginTimings: false } } },
    })
    expect(
      config({ build: { rolldownOptions: { checks: { pluginTimings: true } } } })
    ).toBeUndefined()
    expect(plugin.apply).toBe("build")
  })
})
