import type { ConfigEnv, ConfigPluginContext, Plugin, UserConfig, ViteDevServer } from "vite"

import { EventEmitter } from "node:events"
import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { resolveConfig } from "../config"
import { NativeApiProject } from "../api/native-project"
import { createApiPlugin } from "./api-plugin"
import { ardoPlugin } from "./plugin"
import { createRouteManifestOptions } from "./route-manifest"
import { createRoutesModule } from "./routes-plugin"
import { generateSearchIndex } from "./search-index"
import { generateContextSidebars } from "./sidebar-index"

let temporary: string
const plugins: Plugin[] = []
const context: ConfigPluginContext = {
  debug: vi.fn<() => void>(),
  info: vi.fn<() => void>(),
  warn: vi.fn<() => void>(),
  error(error) {
    throw new Error(typeof error === "string" ? error : error.message)
  },
  meta: { rolldownVersion: "0.0.0", rollupVersion: "0.0.0", viteVersion: "0.0.0" },
}

beforeEach(async () => {
  temporary = await fs.mkdtemp(path.join(os.tmpdir(), "ardo-native-vite-"))
  await fs.mkdir(path.join(temporary, "src"))
  await fs.mkdir(path.join(temporary, "app/routes"), { recursive: true })
  await fs.writeFile(
    path.join(temporary, "app/routes/home.tsx"),
    "export default function Home() { return null }"
  )
  await fs.writeFile(
    path.join(temporary, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: {
        target: "ES2022",
        module: "ESNext",
        moduleResolution: "Bundler",
        types: [],
        strict: true,
        noEmit: true,
        rootDir: "./src",
      },
      include: ["src/**/*"],
    })
  )
  await fs.writeFile(
    path.join(temporary, "src/index.ts"),
    "/** Read a value. */\nexport function read() { return 1; }"
  )
})

afterEach(async () => {
  for (const plugin of plugins.splice(0)) {
    await closePlugin(plugin)
  }
  vi.restoreAllMocks()
  await fs.rm(temporary, { recursive: true, force: true })
})

async function configure(
  plugin: Plugin,
  command: "build" | "serve" | "preview",
  user: UserConfig = { root: temporary }
): Promise<void> {
  plugins.push(plugin)
  // Vite resolves preview as a production `serve` config.
  const env: ConfigEnv = {
    command: command === "build" ? "build" : "serve",
    mode: command === "serve" ? "development" : "production",
    isPreview: command === "preview",
    isSsrBuild: false,
  }
  const hook = typeof plugin.config === "function" ? plugin.config : plugin.config?.handler
  await hook?.call(context, user, env)
}

function attachServer(plugin: Plugin) {
  const watcher = Object.assign(new EventEmitter(), { add: vi.fn() })
  const ws = { send: vi.fn() }
  const logger = { error: vi.fn() }
  // The harness provides the watcher and transport used by this plugin.
  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
  const server = {
    watcher,
    ws,
    environments: {},
    config: { logger },
    moduleGraph: { invalidateAll: vi.fn() },
    httpServer: new EventEmitter(),
  } as unknown as ViteDevServer
  const hook =
    typeof plugin.configureServer === "function"
      ? plugin.configureServer
      : plugin.configureServer?.handler
  if (hook != null) Reflect.apply(hook, {}, [server])
  return { watcher, ws, logger, server }
}

/** The route table Ardo would serve for the temporary project. */
const routeTable = () =>
  createRoutesModule({ root: temporary, routesDir: path.join(temporary, "app/routes") })
const pageFile = () => path.join(temporary, "app/routes/api-reference/functions/read.md")
const readPage = async () => fs.readFile(pageFile(), "utf8")
// Native compiler updates need the same polling window as the real watcher tests.
const pollOptions = { timeout: 10_000 }
// A test that waits for several compiler runs in turn needs a window for each one; the default
// 5 s test timeout would end it before a single slow run reaches its poll timeout.
const compilerRunsTimeout = (runs: number) => ({ timeout: runs * pollOptions.timeout })

describe("native API build and development plugin", () => {
  it("generates native Markdown before route scanning and closes build sessions", async () => {
    const selected = ardoPlugin({ api: true })
    const apiIndex = selected.findIndex((plugin) => plugin.name === "ardo:api")
    const routesIndex = selected.findIndex((plugin) => plugin.name === "ardo:routes")
    expect(apiIndex).toBeLessThan(routesIndex)
    expect(selected[apiIndex].enforce).toBe("pre")
    const close = vi.spyOn(NativeApiProject.prototype, "close")
    await configure(selected[apiIndex], "build")
    expect(close).toHaveBeenCalledTimes(1)
    expect(routeTable()).toContain(
      'id: "app/routes/api-reference/functions/read.md", path: "/api-reference/functions/read"'
    )
    expect(await readPage()).toContain("Read a value.")
  })

  it("localizes API pages, namespace groups, and search using the output locale", async () => {
    await fs.writeFile(
      path.join(temporary, "src/helpers.ts"),
      `
      export interface Options { count: number }
      /** Public source comment. */
      export function add(options: Options): Options { return options }
      export const PI = 3.14
    `
    )
    await fs.writeFile(
      path.join(temporary, "src/index.ts"),
      `
      import * as helpers from "./helpers.js"
      /** Namespace source comment. */
      export * as utils from "./helpers.js"
      export { helpers }
      export declare function read(value: utils.Options): helpers.Options
      import type * as utils from "./helpers.js"
    `
    )
    const cases = [
      {
        id: "en",
        title: "API Reference",
        functions: "Functions",
        namespaces: "Namespaces",
        params: "Parameters",
        returns: "Returns",
        headers: "Name | Type | Required",
        required: "Yes",
      },
      {
        id: "de",
        title: "API-Referenz",
        functions: "Funktionen",
        namespaces: "Namensräume",
        params: "Parameter",
        returns: "Rückgabewert",
        headers: "Name | Typ | Erforderlich",
        required: "Ja",
      },
      {
        id: "es",
        title: "Referencia de la API",
        functions: "Funciones",
        namespaces: "Espacios de nombres",
        params: "Parámetros",
        returns: "Valor devuelto",
        headers: "Nombre | Tipo | Obligatorio",
        required: "Sí",
      },
      {
        id: "fr",
        title: "Référence de l’API",
        functions: "Fonctions",
        namespaces: "Espaces de noms",
        params: "Paramètres",
        returns: "Valeur de retour",
        headers: "Nom | Type | Obligatoire",
        required: "Oui",
      },
      {
        id: "it",
        title: "API personalizzate",
        functions: "Funzioni",
        namespaces: "Namespaces",
        params: "Parametri",
        returns: "Returns",
        headers: "Name | Type | Required",
        required: "Yes",
        custom: {
          title: "API personalizzate",
          labels: { function: "Funzioni", parameters: "Parametri" },
        },
      },
    ]
    const i18n = { defaultLocale: "en", locales: cases.map(({ id }) => ({ id })) }
    const api = cases.map(({ id, custom }) => ({
      entryPoints: { "my-lib": "./src/index.ts" },
      tsconfig: "./tsconfig.json",
      out: `${id}/api-reference`,
      ...custom,
    }))
    for (const plugin of ardoPlugin({ api, i18n }).filter(({ name }) => name === "ardo:api"))
      await configure(plugin, "build")
    const routesDir = path.join(temporary, "app/routes")
    const options = createRouteManifestOptions(
      resolveConfig(
        {
          title: "Test",
          i18n,
          versioning: {
            current: "v6",
            directories: ["api-reference"],
            versions: [{ id: "v6", path: "/v6/" }],
          },
        },
        temporary
      )
    )
    const sidebars = await generateContextSidebars(routesDir, options)
    const search = await generateSearchIndex(routesDir, options)
    for (const test of cases) {
      const ref = `/${test.id}/api-reference`
      const read = (file: string) => fs.readFile(path.join(routesDir, ref.slice(1), file), "utf8")
      const index = await read("index.md")
      expect(index).toContain(`# ${test.title}`)
      expect(index).toContain(`### ${test.functions}`)
      expect(index).toContain(`### ${test.namespaces}`)
      expect(index).toContain(`[utils](${ref}/namespaces/utils)`)
      const utils = await read("namespaces/utils/index.md")
      expect(utils).toContain("Namespace source comment.")
      expect(utils).toContain(`[add](${ref}/namespaces/utils/add)`)
      expect(await read("namespaces/helpers/index.md")).toContain(
        `[PI](${ref}/namespaces/helpers/pi)`
      )
      const add = await read("namespaces/utils/add.md")
      expect(add).toContain('import { utils } from "my-lib"')
      expect(add).toContain("Public source comment.")
      expect(add).toContain(`## ${test.params}`)
      expect(add).toContain(`## ${test.returns}`)
      expect(add).toContain(`| ${test.headers} |`)
      expect(add).toContain(
        `| [\` Options \`](${ref}/namespaces/utils/options) | ${test.required} |`
      )
      const readMarkdown = await read("functions/read.md")
      expect(readMarkdown).toContain(`[\` utils.Options \`](${ref}/namespaces/utils/options)`)
      expect(readMarkdown).toContain(`[\` helpers.Options \`](${ref}/namespaces/helpers/options)`)
      expect(sidebars[`${test.id}:api-reference`]).toContainEqual(
        expect.objectContaining({
          text: test.functions,
          items: [
            expect.objectContaining({ text: "read", publicPath: `/v6${ref}/functions/read` }),
          ],
        })
      )
      expect(sidebars[`${test.id}:api-reference`]).toContainEqual(
        expect.objectContaining({
          text: test.namespaces,
          items: expect.arrayContaining([
            expect.objectContaining({ text: "utils", to: `${ref}/namespaces/utils` }),
          ]),
        })
      )
      expect(search).toContainEqual(
        expect.objectContaining({
          pageTitle: "read",
          localeId: test.id,
          title: test.params,
          section: `${test.title} > ${test.functions}`,
          routePath: "/api-reference/functions/read",
        })
      )
    }
  })

  it(
    "updates source docs, keeps successful pages on errors, recovers, removes exports, and cleans up listeners",
    // The first extraction, then four updates.
    compilerRunsTimeout(5),
    async () => {
      const plugin = createApiPlugin(true)
      await configure(plugin, "serve")
      const { watcher, ws, logger } = attachServer(plugin)
      const source = path.join(temporary, "src/index.ts")
      // The reload is sent after the entire update, including obsolete page removal.
      const message = () => expect.poll(() => ws.send.mock.lastCall?.[0], pollOptions)
      await fs.writeFile(
        source,
        '/** Updated documentation. */\nexport function read() { return "guest"; }'
      )
      watcher.emit("change", source)
      await message().toMatchObject({ type: "full-reload" })
      const good = await readPage()
      expect(good).toContain("Updated documentation.")
      expect(good).toContain("string")

      ws.send.mockClear()
      await fs.writeFile(source, 'export function read(): number { return "wrong"; }')
      watcher.emit("change", source)
      await message().toMatchObject({
        type: "error",
        err: { plugin: "ardo:api" },
      })
      expect(logger.error).toHaveBeenCalledTimes(1)
      expect(await readPage()).toBe(good)

      ws.send.mockClear()
      await fs.writeFile(source, "/** Recovered. */\nexport function read() { return true; }")
      watcher.emit("change", source)
      await message().toMatchObject({ type: "full-reload" })
      const recovered = await readPage()
      expect(recovered).toContain("Recovered.")
      expect(recovered).toContain("boolean")

      ws.send.mockClear()
      await fs.writeFile(source, 'export * from "./added.js";')
      const added = path.join(temporary, "src/added.ts")
      await fs.writeFile(added, '/** New export. */\nexport const label = "retained";')
      watcher.emit("add", added)
      watcher.emit("change", source)
      await message().toMatchObject({ type: "full-reload" })
      expect(
        await fs.readFile(
          path.join(temporary, "app/routes/api-reference/variables/label.md"),
          "utf8"
        )
      ).toContain("New export.")
      await expect(fs.access(pageFile())).rejects.toMatchObject({ code: "ENOENT" })
      expect(routeTable()).toContain('path: "/api-reference/variables/label"')
      await closePlugin(plugin)
      expect(watcher.listenerCount("change")).toBe(0)
      expect(watcher.listenerCount("add")).toBe(0)
      expect(watcher.listenerCount("unlink")).toBe(0)
    }
  )

  it("suppresses stale snapshots and does not rewrite pages for body-only changes", async () => {
    const plugin = createApiPlugin(true)
    await configure(plugin, "serve")
    const { watcher, ws } = attachServer(plugin)
    const initial = await fs.stat(pageFile(), { bigint: true })
    const source = path.join(temporary, "src/index.ts")
    const { started, release, extraction } = delayNextExtraction()
    await fs.writeFile(
      source,
      '/** Read a value. */\nexport function read() { return "obsolete"; }'
    )
    watcher.emit("change", source)
    await started
    await fs.writeFile(source, "/** Read a value. */\nexport function read() { return true; }")
    watcher.emit("change", source)
    release()
    await expect.poll(readPage, pollOptions).toContain("boolean")
    // Pages are written before the reload goes out, so wait for the message as well.
    await expect
      .poll(
        () => ws.send.mock.calls.filter(([message]) => message.type === "full-reload"),
        pollOptions
      )
      .toHaveLength(1)
    const published = await fs.stat(pageFile(), { bigint: true })
    expect(published.mtimeNs).not.toBe(initial.mtimeNs)
    await fs.writeFile(source, "/** Read a value. */\nexport function read() { return false; }")
    watcher.emit("change", source)
    await expect.poll(() => extraction.mock.calls.length, pollOptions).toBe(3)
    // Closing waits for the update to finish, so this assertion does not race extraction.
    await closePlugin(plugin)
    const unchanged = await fs.stat(pageFile(), { bigint: true })
    expect(unchanged.mtimeNs).toBe(published.mtimeNs)
    expect(ws.send.mock.calls.filter(([message]) => message.type === "full-reload")).toHaveLength(1)
  })

  it("leaves the compiler and generated pages alone in preview", async () => {
    const extract = vi.spyOn(NativeApiProject.prototype, "extract")
    await configure(createApiPlugin(true), "preview")
    expect(extract).not.toHaveBeenCalled()
    await expect(fs.access(path.join(temporary, "app/routes/api-reference"))).rejects.toMatchObject(
      {
        code: "ENOENT",
      }
    )
  })

  it("rejects the removed TypeDoc option instead of silently omitting API documentation", () => {
    for (const typedoc of [true, false, { entryPoints: ["./src/index.ts"] }]) {
      // @ts-expect-error TypeDoc configuration was removed in the major migration.
      expect(() => ardoPlugin({ typedoc })).toThrow("The typedoc option was removed")
    }
  })

  it("generates separate native projects before scanning their combined routes", async () => {
    const selected = ardoPlugin({
      api: [
        { entryPoints: ["./src/index.ts"], tsconfig: "./tsconfig.json", out: "api/alpha" },
        { entryPoints: ["./src/index.ts"], tsconfig: "./tsconfig.json", out: "api/beta" },
      ],
    })
    const routesIndex = selected.findIndex((plugin) => plugin.name === "ardo:routes")
    const sources = selected.filter((plugin) => plugin.name === "ardo:api")
    expect(sources).toHaveLength(2)
    for (const source of sources) {
      expect(selected.indexOf(source)).toBeLessThan(routesIndex)
      await configure(source, "build")
    }
    const routes = routeTable()
    expect(routes).toContain('path: "/api/alpha/functions/read"')
    expect(routes).toContain('path: "/api/beta/functions/read"')
  })

  it.each([
    ["api", "api"],
    ["api", "api/alpha"],
    ["api/alpha", "api/alpha/../alpha"],
    ["api/alpha", "API/ALPHA"],
  ])(
    "rejects overlapping outputs %s and %s before compiler startup or writes",
    async (first, second) => {
      const extract = vi.spyOn(NativeApiProject.prototype, "extract")
      const selected = ardoPlugin({
        api: [first, second].map((out) => ({
          entryPoints: ["./src/index.ts"],
          tsconfig: "./tsconfig.json",
          out,
        })),
      })
      const source = selected.find((plugin) => plugin.name === "ardo:api")!
      await expect(configure(source, "build")).rejects.toThrow("non-overlapping api.out")
      expect(extract).not.toHaveBeenCalled()
      await expect(fs.access(path.join(temporary, "app/routes/api"))).rejects.toMatchObject({
        code: "ENOENT",
      })
    }
  )

  it("rejects an empty project list", () => {
    expect(() => ardoPlugin({ api: [] })).toThrow("at least one project")
  })

  it("closes earlier development sessions if a later project fails during initialization", async () => {
    await fs.writeFile(
      path.join(temporary, "src/broken.ts"),
      'export const value: number = "wrong";'
    )
    await fs.writeFile(
      path.join(temporary, "valid.json"),
      JSON.stringify({ extends: "./tsconfig.json", files: ["src/index.ts"], include: [] })
    )
    const extraction = vi.spyOn(NativeApiProject.prototype, "extract")
    const close = vi.spyOn(NativeApiProject.prototype, "close")
    const sources = ardoPlugin({
      api: [
        { entryPoints: ["./src/index.ts"], tsconfig: "./valid.json", out: "api/valid" },
        { entryPoints: ["./src/broken.ts"], tsconfig: "./tsconfig.json", out: "api/invalid" },
      ],
    }).filter((plugin) => plugin.name === "ardo:api")
    await configure(sources[0], "serve")
    await expect(configure(sources[1], "serve")).rejects.toThrow("not assignable")
    for (const project of extraction.mock.contexts) expect(close.mock.contexts).toContain(project)
    await fs.writeFile(path.join(temporary, "src/broken.ts"), 'export const value = "fixed";')
    await configure(sources[0], "serve")
    await configure(sources[1], "serve")
    expect(
      await fs.readFile(path.join(temporary, "app/routes/api/invalid/variables/value.md"), "utf8")
    ).toContain("fixed")
  })
})

async function closePlugin(plugin: Plugin): Promise<void> {
  const hook =
    typeof plugin.closeBundle === "function" ? plugin.closeBundle : plugin.closeBundle?.handler
  if (hook != null) await Reflect.apply(hook, {}, [])
}

function delayNextExtraction() {
  // The delegate is called with the original receiver inside the controlled mock.
  // eslint-disable-next-line @typescript-eslint/unbound-method
  const original = NativeApiProject.prototype.extract
  const extraction = vi.spyOn(NativeApiProject.prototype, "extract")
  let release!: () => void
  let ready!: () => void
  const started = new Promise<void>((resolve) => {
    ready = resolve
  })
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  extraction.mockImplementationOnce(async function (this: NativeApiProject, changes) {
    const result = await original.call(this, changes)
    ready()
    await gate
    return result
  })
  return { started, release, extraction }
}

describe("shared native extraction", () => {
  it("reuses a build's extraction for later config evaluations and stops its compiler early", async () => {
    const extract = vi.spyOn(NativeApiProject.prototype, "extract")
    const close = vi.spyOn(NativeApiProject.prototype, "close")
    await configure(createApiPlugin(true), "build")
    expect(close).toHaveBeenCalledTimes(1)
    // React Router's child compiler and prerender server evaluate the config again.
    await configure(createApiPlugin(true), "serve")
    await configure(createApiPlugin(true), "serve")
    expect(extract).toHaveBeenCalledTimes(1)
    expect(close).toHaveBeenCalledTimes(1)
    expect(await readPage()).toContain("Read a value.")
  })

  it("extracts again when a later build or server in the same process sees changed sources", async () => {
    const extract = vi.spyOn(NativeApiProject.prototype, "extract")
    await configure(createApiPlugin(true), "build")
    const source = path.join(temporary, "src/index.ts")
    await fs.writeFile(source, "/** Renamed. */\nexport function renamed() { return 1; }")
    await configure(createApiPlugin(true), "build")
    expect(extract).toHaveBeenCalledTimes(2)
    const renamed = path.join(temporary, "app/routes/api-reference/functions/renamed.md")
    expect(await fs.readFile(renamed, "utf8")).toContain("Renamed.")
    await expect(fs.access(pageFile())).rejects.toMatchObject({ code: "ENOENT" })
    // The second build's result is current again, so later config evaluations reuse it.
    await configure(createApiPlugin(true), "serve")
    expect(extract).toHaveBeenCalledTimes(2)
    await fs.writeFile(source, "/** Read a value. */\nexport function read() { return 1; }")
    await configure(createApiPlugin(true), "serve")
    expect(extract).toHaveBeenCalledTimes(3)
    expect(await readPage()).toContain("Read a value.")
  })

  it("keeps the development compiler for the attached server and shares it with later instances", async () => {
    const extract = vi.spyOn(NativeApiProject.prototype, "extract")
    const close = vi.spyOn(NativeApiProject.prototype, "close")
    const plugin = createApiPlugin(true)
    await configure(plugin, "serve")
    const { watcher } = attachServer(plugin)
    await configure(createApiPlugin(true), "serve")
    expect(extract).toHaveBeenCalledTimes(1)
    expect(close).not.toHaveBeenCalled()
    const source = path.join(temporary, "src/index.ts")
    await fs.writeFile(source, "/** Shared documentation. */\nexport function read() { return 1; }")
    watcher.emit("change", source)
    await expect.poll(readPage, pollOptions).toContain("Shared documentation.")
    await closePlugin(plugin)
    expect(close).toHaveBeenCalledTimes(1)
    // A server started after the previous one closed compiles again.
    await configure(createApiPlugin(true), "serve")
    expect(extract).toHaveBeenCalledTimes(3)
  })
})

describe("compiler handover", () => {
  it("keeps the compiler for a restarted server until the last holder closes", async () => {
    const close = vi.spyOn(NativeApiProject.prototype, "close")
    const previous = createApiPlugin(true)
    await configure(previous, "serve")
    attachServer(previous)
    // Vite creates the restarted server before it closes the previous one.
    const next = createApiPlugin(true)
    await configure(next, "serve")
    const { watcher } = attachServer(next)
    await closePlugin(previous)
    expect(close).not.toHaveBeenCalled()
    const source = path.join(temporary, "src/index.ts")
    await fs.writeFile(source, "/** After restart. */\nexport function read() { return 1; }")
    watcher.emit("change", source)
    await expect.poll(readPage, pollOptions).toContain("After restart.")
    await closePlugin(next)
    expect(close).toHaveBeenCalledTimes(1)
  })
})
