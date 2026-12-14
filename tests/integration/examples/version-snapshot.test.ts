import assert from "node:assert/strict"
import { execFileSync, spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { createTestProject } from "./project"

const project = createTestProject()
const client = path.join(project, "site-output/client")
const archive = path.join(project, "version-snapshots/releases/v1.tar.gz")
const appRoutes = path.join(project, "app/routes")
const ardo = path.join(project, "node_modules/.bin/ardo")
const firstBase = "/project/releases/v1"

function writeVersion(current: "v1" | "v2") {
  const versions = [{ id: "v1", path: "/releases/v1/" }]
  if (current === "v2") versions.unshift({ id: "v2", path: "/releases/v2/" })
  fs.writeFileSync(
    path.join(project, "ardo.config.ts"),
    `import { defineArdoConfig } from "ardo/config"
export default defineArdoConfig({
  title: "Snapshot example",
  base: "/project/",
  outDir: "site-output",
  versioning: { current: "${current}", directories: ["guide"], versions: ${JSON.stringify(versions)} },
})
`
  )
  fs.writeFileSync(path.join(appRoutes, "guide/start.md"), `# Published content for ${current}\n`)
}

function run(...args: string[]) {
  return execFileSync(process.execPath, [ardo, ...args], { cwd: project, encoding: "utf8" })
}

function html(file: string) {
  return fs.readFileSync(path.join(client, file), "utf8")
}

function failedRun(...args: string[]) {
  const result = spawnSync(process.execPath, [ardo, ...args], { cwd: project, encoding: "utf8" })
  expect(result.status).toBe(1)
  return result.stderr
}

afterAll(() => fs.rmSync(project, { recursive: true, force: true }))

describe("version snapshots from real static builds", () => {
  let firstPage: string
  let firstAsset: string

  beforeAll(() => {
    fs.rmSync(appRoutes, { recursive: true })
    fs.mkdirSync(path.join(appRoutes, "guide"), { recursive: true })
    fs.writeFileSync(path.join(appRoutes, "index.md"), "# Project homepage\n")
    fs.rmSync(path.join(project, "vite.config.ts"), { force: true })
    writeVersion("v1")
    run("build", "--logLevel", "error")
    firstPage = html("releases/v1/guide/start/index.html")
    const asset = /src="\/project\/(assets\/[^"]+\.js)"/u.exec(firstPage)?.[1]
    if (asset == null) throw new Error("The first build did not reference a deployed entry chunk.")
    firstAsset = asset
    run("version", "snapshot", "v1")
    writeVersion("v2")
    run("build", "--snapshots", "version-snapshots", "--logLevel", "error")
  }, 180_000)

  it("preserves the first release alongside the new pages, assets, and manifest", () => {
    expect(html("releases/v1/guide/start/index.html")).toBe(firstPage)
    expect(firstPage).toContain("Published content for v1")
    expect(html("releases/v2/guide/start/index.html")).toContain("Published content for v2")
    expect(html("releases/v1/index.html")).toContain(`${firstBase}/guide/start`)
    expect(fs.statSync(path.join(client, firstAsset)).size).toBeGreaterThan(0)
    expect(html("index.html")).toContain("Project homepage")
    expect(html("versions.json")).toContain('"current": "v2"')
    expect(fs.statSync(archive).size).toBeGreaterThan(0)
    expect(fs.existsSync(path.join(client, ".nojekyll"))).toBe(true)
  })

  it("rejects snapshot paths inside build outputs, including aliases, before either output is cleared", () => {
    const symlink = path.join(project, "snapshot-alias")
    fs.symlinkSync(path.join(project, "site-output/server"), symlink, "junction")
    for (const destination of ["site-output/client/retained", "snapshot-alias/retained"]) {
      expect(failedRun("build", "--snapshots", destination)).toContain("must be separate")
      expect(html("releases/v1/guide/start/index.html")).toBe(firstPage)
    }
  })

  it("leaves current public assets intact if an archived asset conflicts", () => {
    const publicFile = path.join(project, "public", firstAsset)
    fs.mkdirSync(path.dirname(publicFile), { recursive: true })
    fs.writeFileSync(publicFile, "current public bytes")
    try {
      expect(
        failedRun("build", "--snapshots", "version-snapshots", "--logLevel", "error")
      ).toContain(`Snapshot asset "${firstAsset}" conflicts`)
      expect(html(firstAsset)).toBe("current public bytes")
      expect(fs.existsSync(path.join(client, "releases/v1"))).toBe(false)
    } finally {
      fs.rmSync(publicFile)
    }
  })

  it("reports a missing archive and refuses to restore corrupted bytes", () => {
    expect(failedRun("build", "--snapshots", "missing", "--logLevel", "error")).toContain(
      'Missing snapshot for "v1"'
    )
    fs.appendFileSync(archive, "invalid")
    expect(failedRun("build", "--snapshots", "version-snapshots", "--logLevel", "error")).toContain(
      'Snapshot checksum mismatch for "v1"'
    )
    expect(fs.existsSync(path.join(client, "releases/v1/index.html"))).toBe(false)
  })
})

it("keeps /v1/ and its assets online after releasing the whole site under /v2/", () => {
  const root = createTestProject()
  try {
    const routes = path.join(root, "app/routes")
    const output = path.join(root, "build/client")
    fs.rmSync(routes, { recursive: true })
    fs.mkdirSync(routes, { recursive: true })
    fs.rmSync(path.join(root, "vite.config.ts"), { force: true })
    const cli = path.join(root, "node_modules/.bin/ardo")
    const build = (id: string, ids: string[], ...args: string[]) => {
      fs.writeFileSync(path.join(routes, "index.md"), `# Release ${id} homepage\n`)
      const versions = ids.map((version) => ({ id: version, path: `/${version}/` }))
      fs.writeFileSync(
        path.join(root, "ardo.config.ts"),
        `export default { title: "Snapshot example", versioning: { current: "${id}", versions: ${JSON.stringify(versions)} } }`
      )
      execFileSync(process.execPath, [cli, "build", "--logLevel", "error", ...args], { cwd: root })
    }
    build("v1", ["v1"])
    execFileSync(process.execPath, [cli, "version", "snapshot", "v1"], { cwd: root })
    build("v2", ["v2", "v1"], "--snapshots", "version-snapshots")
    const first = fs.readFileSync(path.join(output, "v1/index.html"), "utf8")
    const asset = /src="\/(v1\/assets\/[^"]+\.js)"/u.exec(first)?.[1]
    assert.ok(asset, "The first build did not reference a versioned entry chunk.")
    expect(fs.statSync(path.join(output, asset)).size).toBeGreaterThan(0)
    expect(first).toContain("Release v1 homepage")
    expect(fs.readFileSync(path.join(output, "v2/index.html"), "utf8")).toContain(
      "Release v2 homepage"
    )
    expect(fs.readFileSync(path.join(output, "index.html"), "utf8")).toContain("url=/v2/")
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
