import type { ViteDevServer } from "vite"

import { execFileSync } from "node:child_process"
import fs, { existsSync, readFileSync, statSync } from "node:fs"
import { EventEmitter } from "node:events"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type * as GitUtils from "./git-utils"

import { readGitIgnoredFiles } from "./git-utils"
import { normalizePath } from "./path-utils"
import {
  createRouteSourceCache,
  getRouteSources,
  readRouteSources,
  type RouteSourceCache,
} from "./route-sources"
import { ardoRoutesPlugin, type RoutesPluginState } from "./routes-plugin"
import { scanRoutesSync } from "./routes-core"

vi.mock("node:fs", async (importOriginal) => {
  const actual = await importOriginal<typeof fs>()
  return {
    ...actual,
    default: actual,
    existsSync: vi.fn(actual.existsSync),
    readFileSync: vi.fn(actual.readFileSync),
    statSync: vi.fn(actual.statSync),
  }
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
  vi.clearAllMocks()
})

afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true })
})

function write(relativePath: string, source: string) {
  const file = path.join(routesDir, relativePath)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, source)
}

/** A route file as these tests name it: relative to the routes directory, with forward slashes. */
function routeName(file: string): string {
  return normalizePath(path.relative(routesDir, file))
}

/** The route files a mocked `fs` function was called for since the last call, sorted. */
function routeFilesCalled(fn: (file: string) => unknown): string[] {
  const mock = vi.mocked(fn)
  const files = mock.mock.calls
    .map(([file]) => String(file))
    .filter((file) => normalizePath(file).startsWith(`${normalizePath(routesDir)}/`))
    .map((file) => routeName(file))
  mock.mockClear()
  return files.sort()
}

const routeFilesRead = () => routeFilesCalled(readFileSync)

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
    [...sources].map(([file, { sourcePath }]) => [routeName(file), sourcePath])
  )
}

function git(args: string[]) {
  const identity = ["-c", "user.name=Test", "-c", "user.email=test@example.com"]
  const quiet = ["-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null"]
  execFileSync("git", [...identity, ...quiet, ...args], { cwd: root, stdio: "ignore" })
}

function commitAll() {
  git(["init", "--quiet"])
  git(["add", "."])
  git(["commit", "--quiet", "-m", "Pages"])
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
    expect([...cache.files.keys()].map((file) => routeName(file)).sort()).toStrictEqual([
      "guide/one.md",
      "guide/three.md",
    ])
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
        [...sources].map(([file, source]) => [routeName(file), source.lastUpdated])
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
function attachPlugin(state?: RoutesPluginState) {
  const watcher = Object.assign(new EventEmitter(), { add: vi.fn() })
  const moduleGraph = { getModuleById: vi.fn(), invalidateModule: vi.fn() }
  const environments = { client: { moduleGraph }, ssr: { moduleGraph } }
  // The plugin reads only the watcher, the transport, and the module graphs.
  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
  const server = { watcher, ws: { send: vi.fn() }, environments } as unknown as ViteDevServer
  const plugin = ardoRoutesPlugin({}, state)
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

/** Rewrite a route file with the same size and timestamps, so only an event can tell. */
function rewriteUnnoticed(relativePath: string, source: string) {
  const file = path.join(routesDir, relativePath)
  const { atime, mtime } = fs.statSync(file)
  write(relativePath, source)
  fs.utimesSync(file, atime, mtime)
}

describe("route sources in development", () => {
  it("keeps a declaration until the watcher reports a change to its file", async () => {
    const page = path.join(routesDir, "guide/page.md")
    write("guide/page.md", "---\nsourceFile: docs/a.md\n---\n# Page\n")
    write("guide/other.md", "# Other\n")
    const { report, routeTable } = attachPlugin()
    expect(await routeTable()).toContain('"sourcePath":"docs/a.md"')
    expect(routeFilesRead()).toStrictEqual(["guide/other.md", "guide/page.md"])

    rewriteUnnoticed("guide/page.md", "---\nsourceFile: docs/b.md\n---\n# Page\n")
    expect(await routeTable()).toContain('"sourcePath":"docs/a.md"')
    expect(routeFilesRead()).toStrictEqual([])

    report("change", page)
    expect(await routeTable()).toContain('"sourcePath":"docs/b.md"')
    expect(routeFilesRead()).toStrictEqual(["guide/page.md"])

    // Another server keeps its own declarations, read from the current files.
    expect(await attachPlugin().routeTable()).toContain('"sourcePath":"docs/b.md"')
  })

  it("rereads only the saved file after several saves before the next rebuild", async () => {
    const page = path.join(routesDir, "guide/page.md")
    write("guide/page.md", "# Page\n")
    write("guide/other.md", "# Other\n")
    const { report, routeTable } = attachPlugin()
    await routeTable()
    routeFilesRead()
    report("change", page)
    report("change", page)
    await routeTable()
    expect(routeFilesRead()).toStrictEqual(["guide/page.md"])
  })

  it("dates routes again only for files the watcher reported", async () => {
    write("guide/tracked.md", "# Tracked\n")
    write("guide/also-tracked.md", "# Also tracked\n")
    commitAll()
    write("guide/new.md", "# New\n")
    write("guide/other-new.md", "# Other new\n")
    const { report, routeTable } = attachPlugin()
    await routeTable()
    expect(routeFilesCalled(statSync)).toStrictEqual(["guide/new.md", "guide/other-new.md"])
    expect(routeFilesCalled(existsSync)).toStrictEqual([
      "guide/also-tracked.md",
      "guide/tracked.md",
    ])

    write("guide/new.md", "# New, edited\n")
    report("change", path.join(routesDir, "guide/new.md"))
    write("guide/tracked.md", "# Tracked, edited\n")
    report("change", path.join(routesDir, "guide/tracked.md"))
    await routeTable()
    expect(routeFilesCalled(statSync)).toStrictEqual(["guide/new.md"])
    expect(routeFilesCalled(existsSync)).toStrictEqual(["guide/tracked.md"])
  })

  it("forgets the routes a generator rewrote when it asks to", async () => {
    write("news/post.md", "---\nsourceFile: posts/a.md\n---\n# Post\n")
    const state: RoutesPluginState = {}
    const { routeTable } = attachPlugin(state)
    expect(await routeTable()).toContain('"sourcePath":"posts/a.md"')

    rewriteUnnoticed("news/post.md", "---\nsourceFile: posts/b.md\n---\n# Post\n")
    state.forgetRouteSources?.((file) => file.endsWith("/news/post.md"))
    expect(await routeTable()).toContain('"sourcePath":"posts/b.md"')
  })

  // Creating links needs extra privileges on Windows.
  it.skipIf(process.platform === "win32")("reads a linked route on every rebuild", async () => {
    const target = path.join(root, "outside.md")
    fs.writeFileSync(target, "---\nsourceFile: docs/a.md\n---\n# Linked\n")
    fs.symlinkSync(target, path.join(routesDir, "guide/linked.md"))
    const { routeTable } = attachPlugin()
    expect(await routeTable()).toContain('"sourcePath":"docs/a.md"')
    // The watcher reports the target, outside the routes, never the link.
    fs.writeFileSync(target, "---\nsourceFile: docs/b.md\n---\n# Linked\n")
    expect(await routeTable()).toContain('"sourcePath":"docs/b.md"')
  })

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

  it("drops an ignore check that was running when an ignore file changed", async () => {
    write("guide/one.md", "# One\n")
    const { report, routeTable } = attachPlugin()
    const running = routeTable()
    report("change", path.join(root, ".gitignore"))
    await running
    expect(askedGit()).toStrictEqual([["guide/one.md"]])
    await routeTable()
    expect(askedGit()).toStrictEqual([["guide/one.md"]])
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
