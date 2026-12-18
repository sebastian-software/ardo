import type { ViteDevServer } from "vite"

import { execFileSync } from "node:child_process"
import fs, { readFileSync } from "node:fs"
import { EventEmitter } from "node:events"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type * as GitUtils from "./git-utils"

import { readGitIgnoredFiles } from "./git-utils"
import {
  createRouteSourceCache,
  getRouteSources,
  readRouteSources,
  type RouteSourceCache,
} from "./route-sources"
import { ardoRoutesPlugin } from "./routes-plugin"
import { scanRoutesSync } from "./routes-core"

vi.mock("node:fs", async (importOriginal) => {
  const actual = await importOriginal<typeof fs>()
  return { ...actual, default: actual, readFileSync: vi.fn(actual.readFileSync) }
})

vi.mock("./git-utils", async (importOriginal) => {
  const actual = await importOriginal<typeof GitUtils>()
  return { ...actual, readGitIgnoredFiles: vi.fn(actual.readGitIgnoredFiles) }
})

let root: string
let routesDir: string

beforeEach(() => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "ardo-route-sources-cache-")))
  routesDir = path.join(root, "app/routes")
  fs.mkdirSync(path.join(routesDir, "guide"), { recursive: true })
  vi.mocked(readFileSync).mockClear()
  vi.mocked(readGitIgnoredFiles).mockClear()
})

afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true })
})

function write(relativePath: string, source: string) {
  fs.writeFileSync(path.join(routesDir, relativePath), source)
}

/** Route files read since the last call, relative to the routes directory. */
function routeFilesRead(): string[] {
  const read = vi
    .mocked(readFileSync)
    .mock.calls.map(([file]) => String(file))
    .filter((file) => file.startsWith(routesDir))
    .map((file) => path.relative(routesDir, file))
  vi.mocked(readFileSync).mockClear()
  return read.sort()
}

/** The paths each `git check-ignore` was asked about since the last call. */
function askedGit(): string[][] {
  const files = vi.mocked(readGitIgnoredFiles).mock.calls.map(([, paths]) => [...paths].sort())
  vi.mocked(readGitIgnoredFiles).mockClear()
  return files
}

function sourcePaths(cache?: RouteSourceCache) {
  const routes = scanRoutesSync({ dir: routesDir, rootDir: routesDir })
  const sources = getRouteSources({ root, routesDir, routes, cache })
  return Object.fromEntries(
    [...sources].map(([file, { sourcePath }]) => [path.relative(routesDir, file), sourcePath])
  )
}

describe("route source declarations", () => {
  it("reads every Markdown page once without declarations from an earlier rebuild", () => {
    write("home.tsx", "export default function Home() {}")
    write("guide/one.md", "---\ntitle: One\n---\n# One\n")
    write("guide/two.mdx", "---\nsourceFile: app/content/two.mdx\n---\n# Two\n")
    expect(sourcePaths()).toStrictEqual({
      "home.tsx": "app/routes/home.tsx",
      "guide/one.md": "app/routes/guide/one.md",
      "guide/two.mdx": "app/content/two.mdx",
    })
    expect(routeFilesRead()).toStrictEqual(["guide/one.md", "guide/two.mdx"])
    sourcePaths()
    expect(routeFilesRead()).toStrictEqual(["guide/one.md", "guide/two.mdx"])
  })

  it("reads only pages without a kept declaration, and forgets routes that are gone", () => {
    write("guide/one.md", "---\ntitle: One\n---\n# One\n")
    write("guide/two.md", "---\nsourceFile: app/content/two.md\n---\n# Two\n")
    const cache = createRouteSourceCache()
    sourcePaths(cache)
    expect(routeFilesRead()).toStrictEqual(["guide/one.md", "guide/two.md"])
    expect(sourcePaths(cache)["guide/two.md"]).toBe("app/content/two.md")
    expect(routeFilesRead()).toStrictEqual([])

    fs.rmSync(path.join(routesDir, "guide/two.md"))
    write("guide/three.md", "# Three\n")
    sourcePaths(cache)
    expect(routeFilesRead()).toStrictEqual(["guide/three.md"])
    expect(
      [...cache.declarations.keys()].map((file) => path.relative(routesDir, file)).sort()
    ).toStrictEqual(["guide/one.md", "guide/three.md"])
  })
})

describe("Git ignore status of routes", () => {
  it("asks Git only about routes it has not answered for", async () => {
    write("guide/one.md", "# One\n")
    write("guide/generated.md", "# Generated\n")
    fs.writeFileSync(path.join(root, ".gitignore"), "app/routes/guide/generated.md\n")
    execFileSync("git", ["init", "--quiet"], { cwd: root })
    const cache = createRouteSourceCache()
    const lastUpdated = async () => {
      const routes = scanRoutesSync({ dir: routesDir, rootDir: routesDir })
      const sources = await readRouteSources({ root, routesDir, routes, cache })
      return Object.fromEntries(
        [...sources].map(([file, source]) => [path.relative(routesDir, file), source.lastUpdated])
      )
    }
    expect(await lastUpdated()).toStrictEqual({
      "guide/generated.md": undefined,
      "guide/one.md": expect.any(Number),
    })
    expect(askedGit()).toStrictEqual([["guide/generated.md", "guide/one.md"]])
    write("guide/two.md", "# Two\n")
    expect(await lastUpdated()).toMatchObject({ "guide/generated.md": undefined })
    expect(askedGit()).toStrictEqual([["guide/two.md"]])
  })
})

/** A routes plugin attached to a stub dev server whose watcher the test drives. */
function attachPlugin() {
  const watcher = Object.assign(new EventEmitter(), { add: vi.fn() })
  const moduleGraph = { getModuleById: vi.fn(), invalidateModule: vi.fn() }
  const environments = { client: { moduleGraph }, ssr: { moduleGraph } }
  // The plugin reads only the watcher, the transport, and the module graphs.
  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
  const server = { watcher, ws: { send: vi.fn() }, environments } as unknown as ViteDevServer
  const plugin = ardoRoutesPlugin()
  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
  const configResolved = plugin.configResolved as (config: unknown) => void
  configResolved({ root, logger: { warnOnce: vi.fn() } })
  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
  const configureServer = plugin.configureServer as (server: ViteDevServer) => void
  configureServer(server)
  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
  const load = plugin.load as (this: unknown, id: string) => Promise<string>
  const routeTable = () => load.call({ environment: { name: "ssr" } }, "\0virtual:ardo/routes")
  /** Report a file event the way chokidar does: as itself and as an `all` event. */
  const report = (event: string, file: string) => {
    watcher.emit(event, file)
    watcher.emit("all", event, file)
  }
  return { report, routeTable }
}

describe("route source declarations in development", () => {
  it("asks Git about every route again after an ignore file changes", async () => {
    write("guide/one.md", "# One\n")
    const { report, routeTable } = attachPlugin()
    await routeTable()
    await routeTable()
    expect(askedGit()).toStrictEqual([["guide/one.md"], []])
    report("change", path.join(root, ".gitignore"))
    await routeTable()
    expect(askedGit()).toStrictEqual([["guide/one.md"]])
  })

  it("keeps a declaration until the watcher reports a change to its file", async () => {
    const page = path.join(routesDir, "guide/page.md")
    write("guide/page.md", "---\nsourceFile: docs/a.md\n---\n# Page\n")
    write("guide/other.md", "# Other\n")
    const { report, routeTable } = attachPlugin()
    expect(await routeTable()).toContain('"sourcePath":"docs/a.md"')
    expect(routeFilesRead()).toStrictEqual(["guide/other.md", "guide/page.md"])

    // Same size and timestamps: only the watcher can tell that the file changed.
    const { atime, mtime } = fs.statSync(page)
    write("guide/page.md", "---\nsourceFile: docs/b.md\n---\n# Page\n")
    fs.utimesSync(page, atime, mtime)
    expect(await routeTable()).toContain('"sourcePath":"docs/a.md"')
    expect(routeFilesRead()).toStrictEqual([])

    report("change", page)
    expect(await routeTable()).toContain('"sourcePath":"docs/b.md"')
    expect(routeFilesRead()).toStrictEqual(["guide/page.md"])

    // Another server keeps its own declarations, read from the current files.
    expect(await attachPlugin().routeTable()).toContain('"sourcePath":"docs/b.md"')
  })

  it("leaves invalid frontmatter to the page and reads it again once it changes", async () => {
    const page = path.join(routesDir, "guide/bad.md")
    write("guide/bad.md", '---\ntitle: "unterminated\nfoo: [\n---\n# Bad\n')
    const { report, routeTable } = attachPlugin()
    expect(await routeTable()).toContain('"sourcePath":"app/routes/guide/bad.md"')

    write("guide/bad.md", "---\nsourceFile: docs/bad.md\n---\n# Fixed\n")
    report("change", page)
    expect(await routeTable()).toContain('"sourcePath":"docs/bad.md"')
  })
})
