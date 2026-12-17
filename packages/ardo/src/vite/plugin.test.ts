import type { Plugin, UserConfig } from "vite"

import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type * as GitUtils from "./git-utils"

import { resetBuildTimeLogForTests } from "../config/build-time"
import { ardoPlugin } from "./plugin"

const { detectGitHash } = vi.hoisted(() => ({
  detectGitHash: vi.fn((_cwd: string): string | undefined => "abc1234"),
}))

vi.mock("./git-utils", async (importOriginal) => ({
  ...(await importOriginal<typeof GitUtils>()),
  detectGitHash,
}))

type ArdoPluginHooks = {
  config: (
    config: UserConfig,
    env: { command: "build" | "serve"; isPreview?: boolean; mode: string }
  ) => UserConfig
  configResolved: (config: {
    base: string
    build: { ssr: boolean }
    environments?: Record<string, { build: { outDir: string } }>
    publicDir?: string
    root: string
  }) => void
  load: (id: string) => Promise<string | undefined>
}

function getMainPlugin(options: Parameters<typeof ardoPlugin>[0]): ArdoPluginHooks {
  const plugin = ardoPlugin(options).find((entry) => entry.name === "ardo")
  if (plugin == null || !hasArdoPluginHooks(plugin)) {
    throw new Error("Main Ardo plugin not found")
  }
  return plugin
}

function hasArdoPluginHooks(plugin: Plugin): plugin is ArdoPluginHooks & Plugin {
  return (
    typeof plugin.config === "function" &&
    typeof plugin.configResolved === "function" &&
    typeof plugin.load === "function"
  )
}

type ConfigResolvedHook = Pick<ArdoPluginHooks, "configResolved">

function hasConfigResolvedHook(plugin: Plugin): plugin is ConfigResolvedHook & Plugin {
  return typeof plugin.configResolved === "function"
}

type TransformHandler = (code: string, id: string) => Promise<{ code: string } | undefined>

type TransformHook = { transform: TransformHandler }

type OrderedTransformHook = { transform: { order: string; handler: TransformHandler } }

function hasTransformHook(plugin: Plugin): plugin is TransformHook & Plugin {
  return typeof plugin.transform === "function"
}

function hasOrderedTransformHook(plugin: Plugin): plugin is OrderedTransformHook & Plugin {
  return typeof plugin.transform === "object" && typeof plugin.transform.handler === "function"
}

function findPlugin<T>(
  plugins: Plugin[],
  name: string,
  guard: (plugin: Plugin) => plugin is T & Plugin
): T {
  const plugin = plugins.find((entry) => entry.name === name)
  if (plugin == null || !guard(plugin)) throw new Error(`Plugin ${name} not found`)
  return plugin
}

describe("ardoPlugin", () => {
  it("installs managed runtime resolution before the remaining app plugins", () => {
    const plugins = ardoPlugin({ icons: false })
    const names = plugins.map((plugin) => plugin.name)
    const boundaryIndex = names.indexOf("ardo:project-boundary")
    const resolverIndex = names.indexOf("ardo:managed-runtime")
    const config = getMainPlugin({ title: "Docs" }).config(
      { root: "/project" },
      { command: "serve", mode: "development" }
    )

    expect(boundaryIndex).toBeGreaterThan(-1)
    expect(resolverIndex).toBeGreaterThan(boundaryIndex)
    expect(config.optimizeDeps?.exclude).toStrictEqual(["ardo/ui/styles.css"])
    expect(config.environments?.ssr.optimizeDeps?.exclude).toBeUndefined()
  })

  it("adds page meta to Markdown routes after Ferromark compiles them", async () => {
    const plugins = ardoPlugin({ icons: false, title: "Docs" })
    const meta = findPlugin(plugins, "ardo", hasOrderedTransformHook).transform
    expect(meta.order).toBe("post")

    findPlugin(plugins, "ardo", hasArdoPluginHooks).configResolved({
      base: "/",
      build: { ssr: false },
      root: "/project",
    })
    const compile = findPlugin(plugins, "ardo:ferromark", hasTransformHook).transform
    // Vite ids are absolute paths with forward slashes, such as C:/project/… on Windows.
    const id = path.resolve("/project/app/routes/guide/start.mdx").replaceAll("\\", "/")
    const source = "---\ntitle: Start\ndescription: Set up Docs.\n---\n\n# Start\n"
    const compiled = await compile(source, id)
    const result = await meta.handler(String(compiled?.code), id)

    expect(result?.code).toContain('{ title: "Start | Docs" }')
    expect(result?.code).toContain('{ name: "description", content: "Set up Docs." }')
  })

  it("isolates the docs dependency graph and preserves consumer options", () => {
    const plugin = getMainPlugin({
      title: "Docs",
      vite: { ssr: { noExternal: ["consumer-ui"], target: "webworker" } },
    })
    const config = plugin.config({ root: "/project" }, { command: "build", mode: "production" })
    expect(config.ssr?.noExternal).toBe(true)
    expect(config.ssr?.external).toBeUndefined()
    expect(config.resolve?.dedupe).toBeUndefined()
    expect(config.environments?.ssr).toMatchObject({ optimizeDeps: { noDiscovery: false } })
    expect(config.server?.fs).toMatchObject({ strict: true, allow: ["/project"] })
    expect(config.ssr?.target).toBe("webworker")
  })

  it("merges the public vite config option into the returned Vite config", () => {
    const plugin = getMainPlugin({
      title: "Docs",
      vite: {
        define: { __BUILD_TIME__: JSON.stringify("custom"), __CUSTOM__: JSON.stringify(true) },
        server: { port: 4455 },
      },
    })

    const config = plugin.config({ root: "/project" }, { command: "build", mode: "production" })

    expect(config.server?.port).toBe(4455)
    expect(config.define).toMatchObject({
      __BUILD_TIME__: '"custom"',
      __CUSTOM__: "true",
    })
  })

  it("builds the client and server environments into outDir", () => {
    const plugin = ardoPlugin({ title: "Docs", outDir: "custom-build" }).find(
      (entry) => entry.name === "ardo:static-site"
    )
    const hook = plugin?.config
    if (typeof hook !== "function") throw new TypeError("Static site plugin not found")

    const config = Reflect.apply(hook, {}, [
      { root: "/project" },
      { command: "build", mode: "production" },
    ]) as UserConfig

    expect(config.appType).toBe("custom")
    expect(config.environments?.client?.build?.outDir).toBe(
      path.resolve("/project/custom-build/client")
    )
    expect(config.environments?.server?.build?.outDir).toBeUndefined()
    expect(config.environments?.ssr?.build?.outDir).toBe(
      path.resolve("/project/custom-build/server")
    )
  })

  it("sets Vite base to the current major version for versioned docs", () => {
    const plugin = getMainPlugin({
      title: "Docs",
      versioning: {
        current: "v3",
        versions: [{ id: "v3", path: "/v3/" }],
      },
    })

    const config = plugin.config({ root: "/project" }, { command: "build", mode: "production" })

    expect(config.base).toBe("/v3/")
  })

  it("uses the deployment base for versioned preview output", () => {
    const plugin = getMainPlugin({
      title: "Docs",
      versioning: {
        current: "v3",
        versions: [{ id: "v3", path: "/v3/" }],
      },
    })

    const config = plugin.config(
      { root: "/project" },
      { command: "serve", isPreview: true, mode: "production" }
    )

    expect(config.base).toBe("/")
  })

  it("preserves an explicit Vite base for versioned preview output", () => {
    const plugin = getMainPlugin({
      title: "Docs",
      versioning: {
        current: "v3",
        versions: [{ id: "v3", path: "/v3/" }],
      },
    })

    const config = plugin.config(
      { root: "/project", base: "/custom/" },
      { command: "serve", isPreview: true, mode: "production" }
    )

    expect(config.base).toBeUndefined()
  })

  it("uses the configured base when Vite loads config for preview", () => {
    const plugin = getMainPlugin({ base: "/ardo/", title: "Docs" })

    const config = plugin.config(
      { root: process.cwd() },
      { command: "serve", isPreview: true, mode: "production" }
    )

    expect(config.base).toBe("/ardo/")
  })

  it("serves from the root unless base is set", () => {
    const plugin = getMainPlugin({ title: "Docs" })

    const config = plugin.config({ root: process.cwd() }, { command: "build", mode: "production" })

    expect(config.base).toBeUndefined()
  })

  it("keeps the Vite base at the version root when i18n is active", () => {
    const plugin = getMainPlugin({
      title: "Docs",
      versioning: {
        current: "v3",
        versions: [{ id: "v3", path: "/v3/" }],
      },
      i18n: {
        defaultLocale: "en",
        locales: [{ id: "en" }, { id: "de", label: "Deutsch" }],
      },
    })

    const config = plugin.config({ root: "/project" }, { command: "build", mode: "production" })

    expect(config.base).toBe("/v3/")
  })

  it("rejects an outDir inside the public folder", () => {
    const plugins = ardoPlugin({ icons: false, title: "Docs", outDir: "public/site" })
    const root = path.resolve("/project")
    const config = { base: "/", build: { ssr: false }, publicDir: path.join(root, "public"), root }
    findPlugin(plugins, "ardo", hasArdoPluginHooks).configResolved(config)
    const staticSite = findPlugin(plugins, "ardo:static-site", hasConfigResolvedHook)

    expect(() => staticSite.configResolved(config)).toThrow(
      /outDir "public\/site" .* is inside the public folder/u
    )
  })

  it("rejects a build environment folder inside the public folder", () => {
    const plugins = ardoPlugin({ icons: false, title: "Docs" })
    const root = path.resolve("/project")
    const config = {
      base: "/",
      build: { ssr: false },
      environments: { client: { build: { outDir: path.join(root, "public/client") } } },
      publicDir: path.join(root, "public"),
      root,
    }
    findPlugin(plugins, "ardo", hasArdoPluginHooks).configResolved(config)
    const staticSite = findPlugin(plugins, "ardo:static-site", hasConfigResolvedHook)

    expect(() => staticSite.configResolved(config)).toThrow(
      /the client build folder .* is inside the public folder/u
    )
  })

  it("uses resolved Vite base in the virtual Ardo config", async () => {
    const plugin = getMainPlugin({ title: "Docs" })

    plugin.configResolved({
      base: "/docs/",
      build: { ssr: false },
      root: "/project",
    })

    const code = await plugin.load("\0virtual:ardo/config")

    expect(String(code)).toContain('"base":"/docs/"')
  })

  it("exposes versioning and i18n URL config in the virtual Ardo config", async () => {
    const plugin = getMainPlugin({
      title: "Docs",
      base: "/docs/",
      versioning: {
        current: "v3",
        versions: [{ id: "v3", path: "/v3/" }],
      },
      i18n: {
        defaultLocale: "en",
        locales: [{ id: "en" }, { id: "de", label: "Deutsch" }],
      },
    })

    plugin.configResolved({
      base: "/docs/v3/",
      build: { ssr: false },
      root: "/project",
    })

    const code = await plugin.load("\0virtual:ardo/config")

    expect(String(code)).toContain('"base":"/docs/v3/"')
    expect(String(code)).toContain('"deploymentBase":"/docs/"')
    expect(String(code)).toContain('"versioning":{')
    expect(String(code)).toContain('"i18n":{"defaultLocale":"en"')
  })

  it("normalizes absolute Vite bases before exposing the virtual Ardo config", async () => {
    const plugin = getMainPlugin({ title: "Docs" })

    plugin.configResolved({
      base: "https://cdn.example.com/assets/docs/",
      build: { ssr: false },
      root: "/project",
    })

    const code = await plugin.load("\0virtual:ardo/config")

    expect(String(code)).toContain('"base":"/assets/docs/"')
  })

  it("names an untitled site after its package", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "ardo-title-"))
    try {
      fs.writeFileSync(path.join(root, "package.json"), '{ "name": "acme-docs" }')
      const plugin = getMainPlugin({})
      plugin.configResolved({ base: "/", build: { ssr: false }, root })

      expect(String(await plugin.load("\0virtual:ardo/config"))).toContain('"title":"acme-docs"')
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  it("normalizes relative Vite bases before exposing the virtual Ardo config", async () => {
    const plugin = getMainPlugin({ title: "Docs" })

    plugin.configResolved({
      base: "./",
      build: { ssr: false },
      root: "/project",
    })

    const code = await plugin.load("\0virtual:ardo/config")

    expect(String(code)).toContain('"base":"/"')
  })

  it("points a brand option to the theme and logo props", () => {
    expect(() =>
      // @ts-expect-error JavaScript configs can still pass the removed option.
      getMainPlugin({ title: "Docs", brand: { color: "blue" } })
    ).toThrow("The brand option moved into JSX")
  })
})

function stubConsole() {
  return {
    log: vi.spyOn(console, "log").mockImplementation(vi.fn()),
    warn: vi.spyOn(console, "warn").mockImplementation(vi.fn()),
  }
}

describe("ardoPlugin buildTime", () => {
  const BUILD = { command: "build", mode: "production" } as const
  const PINNED = "2026-10-15T00:00:00.000Z"

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    resetBuildTimeLogForTests()
  })

  it("pins __BUILD_TIME__ and the client config to the canonical moment", async () => {
    stubConsole()
    const plugin = getMainPlugin({ title: "Docs", buildTime: "2026-10-15T02:00:00+02:00" })
    const config = plugin.config({ root: "/project" }, BUILD)
    plugin.configResolved({ base: "/", build: { ssr: false }, root: "/project" })
    const code = String(await plugin.load("\0virtual:ardo/config"))

    expect(config.define).toMatchObject({ __BUILD_TIME__: JSON.stringify(PINNED) })
    expect(code).toContain(`"buildTime":"${PINNED}"`)
  })

  it("lets Ardo's vite option override the pinned define", () => {
    stubConsole()
    const plugin = getMainPlugin({
      title: "Docs",
      buildTime: "2026-10-15T00:00:00Z",
      vite: { define: { __BUILD_TIME__: JSON.stringify("custom") } },
    })

    expect(plugin.config({ root: "/project" }, BUILD).define).toMatchObject({
      __BUILD_TIME__: '"custom"',
    })
  })

  it("keeps the current clock when buildTime is not set", async () => {
    const log = stubConsole().log
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(new Date("2026-11-07T12:00:00Z"))
    const plugin = getMainPlugin({ title: "Docs" })
    const config = plugin.config({ root: "/project" }, BUILD)
    plugin.configResolved({ base: "/", build: { ssr: false }, root: "/project" })

    expect(config.define).toMatchObject({ __BUILD_TIME__: '"2026-11-07T12:00:00.000Z"' })
    expect(String(await plugin.load("\0virtual:ardo/config"))).toContain(
      '"buildTime":"2026-11-07T12:00:00.000Z"'
    )
    expect(log).not.toHaveBeenCalled()
  })

  it.each([
    [
      "no zone",
      "2026-12-01T00:00:00",
      "[ardo] buildTime must be an RFC 3339 timestamp with a time zone.",
    ],
    ["date only", "2026-12-01", "[ardo] buildTime must be an RFC 3339 timestamp with a time zone."],
    [
      "impossible date",
      "2026-02-30T00:00:00Z",
      "[ardo] buildTime must contain a valid calendar date.",
    ],
    ["non-string", new Date("2026-12-01T00:00:00Z"), "buildTime must be a string."],
  ])("throws from ardoPlugin() for an invalid buildTime (%s)", (_name, buildTime, message) => {
    // @ts-expect-error JavaScript configs can pass values outside the option type.
    expect(() => ardoPlugin({ title: "Docs", buildTime })).toThrow(message)
  })

  it("logs the pinned moment once across plugin instances", () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(new Date("2026-11-07T00:00:00Z"))
    const { log, warn } = stubConsole()
    for (let instance = 0; instance < 2; instance++)
      getMainPlugin({ title: "Docs", buildTime: "2026-10-15T00:00:00Z" }).config(
        { root: "/project" },
        BUILD
      )

    expect(log).toHaveBeenCalledTimes(1)
    expect(log).toHaveBeenCalledWith(`[ardo] Build time pinned to ${PINNED} (buildTime).`)
    expect(warn).not.toHaveBeenCalled()
  })

  it("warns when the pinned moment is in the future", () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(new Date("2026-11-07T00:00:00Z"))
    const { log, warn } = stubConsole()
    getMainPlugin({ title: "Docs", buildTime: "2026-12-01T00:00:00Z" }).config(
      { root: "/project" },
      BUILD
    )

    expect(warn).toHaveBeenCalledWith(
      "[ardo] Build time pinned to 2026-12-01T00:00:00.000Z (buildTime), which is in the future. Posts scheduled up to that moment are published."
    )
    expect(log).not.toHaveBeenCalled()
  })

  it("prints nothing in preview", () => {
    const { log, warn } = stubConsole()
    getMainPlugin({ title: "Docs", buildTime: "2026-10-15T00:00:00Z" }).config(
      { root: "/project" },
      { ...BUILD, isPreview: true }
    )

    expect(log).not.toHaveBeenCalled()
    expect(warn).not.toHaveBeenCalled()
  })
})

describe("ardoPlugin buildHash", () => {
  const BUILD = { command: "build", mode: "production" } as const

  beforeEach(() => {
    detectGitHash.mockClear()
    detectGitHash.mockReturnValue("abc1234")
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  async function loadClientConfig(options: Parameters<typeof ardoPlugin>[0]) {
    const plugin = getMainPlugin(options)
    plugin.config({ root: "/project" }, BUILD)
    plugin.configResolved({ base: "/", build: { ssr: false }, root: "/project" })
    return String(await plugin.load("\0virtual:ardo/config"))
  }

  it("exposes a configured buildHash without detecting the git hash", async () => {
    const code = await loadClientConfig({ title: "Docs", buildHash: "custom-ref" })

    expect(code).toContain('"buildHash":"custom-ref"')
    expect(detectGitHash).not.toHaveBeenCalled()
  })

  it("keeps an empty buildHash as the explicit choice to show no hash", async () => {
    const code = await loadClientConfig({ title: "Docs", buildHash: "" })

    expect(code).toContain('"buildHash":""')
    expect(detectGitHash).not.toHaveBeenCalled()
  })

  it("detects the git hash of the project root when buildHash is not set", async () => {
    const code = await loadClientConfig({ title: "Docs" })

    expect(code).toContain('"buildHash":"abc1234"')
    expect(detectGitHash).toHaveBeenCalledWith("/project")
  })

  it("detects the git hash of the sourceRoot that a staged copy mirrors", async () => {
    const sourceRoot = fs.realpathSync(os.tmpdir())
    const code = await loadClientConfig({ title: "Docs", sourceRoot })

    expect(code).toContain('"buildHash":"abc1234"')
    expect(detectGitHash).toHaveBeenCalledWith(sourceRoot)
    expect(code).not.toContain(sourceRoot)
  })

  it("rejects a sourceRoot that names no directory", () => {
    const plugin = getMainPlugin({ title: "Docs", sourceRoot: "missing-source" })
    plugin.config({ root: "/project" }, BUILD)
    expect(() =>
      plugin.configResolved({ base: "/", build: { ssr: false }, root: "/project" })
    ).toThrow(
      `[ardo] sourceRoot must name an existing directory: ${path.resolve("/project/missing-source")}`
    )
  })
})
