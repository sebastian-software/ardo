import fs, { readFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { getRouteSources } from "./route-sources"
import { scanRoutesSync } from "./routes-core"

vi.mock("node:fs", async (importOriginal) => {
  const actual = await importOriginal<typeof fs>()
  return { ...actual, default: actual, readFileSync: vi.fn(actual.readFileSync) }
})

let root: string
let routesDir: string

beforeEach(() => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "ardo-route-sources-cache-")))
  routesDir = path.join(root, "app/routes")
  fs.mkdirSync(path.join(routesDir, "guide"), { recursive: true })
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

function sourcePaths() {
  const routes = scanRoutesSync({ dir: routesDir, rootDir: routesDir })
  const sources = getRouteSources({ root, routesDir, routes })
  return Object.fromEntries(
    [...sources].map(([file, { sourcePath }]) => [path.relative(routesDir, file), sourcePath])
  )
}

describe("route source declarations", () => {
  it("reads only the Markdown pages that changed since the last route table", () => {
    write("home.tsx", "export default function Home() {}")
    write("guide/one.md", "---\ntitle: One\n---\n# One\n")
    write("guide/two.mdx", "---\nsourceFile: app/content/two.mdx\n---\n# Two\n")
    write("guide/three.md", "# Three\n")
    sourcePaths()
    expect(routeFilesRead()).toStrictEqual(["guide/one.md", "guide/three.md", "guide/two.mdx"])

    expect(sourcePaths()).toStrictEqual({
      "home.tsx": "app/routes/home.tsx",
      "guide/one.md": "app/routes/guide/one.md",
      "guide/two.mdx": "app/content/two.mdx",
      "guide/three.md": "app/routes/guide/three.md",
    })
    expect(routeFilesRead()).toStrictEqual([])

    write("guide/one.md", "---\nsourceFile: app/content/one.md\n---\n# One\n")
    expect(sourcePaths()["guide/one.md"]).toBe("app/content/one.md")
    expect(routeFilesRead()).toStrictEqual(["guide/one.md"])
  })

  it("leaves invalid frontmatter to the page and reads it again once it changes", () => {
    write("guide/bad.md", '---\ntitle: "unterminated\nfoo: [\n---\n# Bad\n')
    write("guide/good.md", "---\nsourceFile: app/content/good.md\n---\n# Good\n")
    expect(sourcePaths()).toStrictEqual({
      "guide/bad.md": "app/routes/guide/bad.md",
      "guide/good.md": "app/content/good.md",
    })
    expect(sourcePaths()["guide/bad.md"]).toBe("app/routes/guide/bad.md")
    routeFilesRead()

    write("guide/bad.md", "---\nsourceFile: app/content/bad.md\n---\n# Fixed\n")
    expect(sourcePaths()["guide/bad.md"]).toBe("app/content/bad.md")
    expect(routeFilesRead()).toStrictEqual(["guide/bad.md"])
  })
})
