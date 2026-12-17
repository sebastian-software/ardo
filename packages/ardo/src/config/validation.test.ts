import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { describe, expect, it } from "vitest"

import { assertOutputDirectory, outputDirectoryErrors } from "./validation"

const root = path.resolve("/project")
const folders = {
  root,
  publicDir: path.join(root, "public"),
  routesDir: path.join(root, "app/routes"),
}

describe("outputDirectoryErrors", () => {
  it.each(["build", "dist/site", "../site", "..public"])("accepts outDir %s", (outDir) => {
    expect(outputDirectoryErrors({ ...folders, outDir })).toStrictEqual([])
  })

  it.each([
    { outDir: "public", folder: "public folder", relation: "is" },
    { outDir: "public/site", folder: "public folder", relation: "is inside" },
    { outDir: "app/routes/build", folder: "routes folder", relation: "is inside" },
    { outDir: "app", folder: "routes folder", relation: "contains" },
    // A case-insensitive file system treats these as the public folder itself.
    { outDir: "Public", folder: "public folder", relation: "is" },
    { outDir: "PUBLIC/site", folder: "public folder", relation: "is inside" },
    // A child name that starts with two dots is still inside.
    { outDir: "public/..build", folder: "public folder", relation: "is inside" },
  ])("rejects outDir $outDir, which $relation the $folder", ({ outDir, folder, relation }) => {
    const errors = outputDirectoryErrors({ ...folders, outDir })

    expect(errors).toHaveLength(1)
    expect(errors[0]).toContain(`outDir "${outDir}"`)
    expect(errors[0]).toContain(`${relation} the ${folder}`)
    expect(errors[0]).toContain('such as "build"')
  })

  it("reports both folders for an outDir around them", () => {
    expect(outputDirectoryErrors({ ...folders, outDir: "." })).toStrictEqual([
      expect.stringContaining("contains the public folder"),
      expect.stringContaining("contains the routes folder"),
    ])
  })

  it("rejects an outDir that links to the public folder", async () => {
    const project = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "ardo-outdir-")))
    try {
      await fs.mkdir(path.join(project, "public"))
      // Junctions need no extra rights on Windows; other systems create a plain folder link.
      await fs.symlink(path.join(project, "public"), path.join(project, "site"), "junction")
      const input = {
        root: project,
        publicDir: path.join(project, "public"),
        routesDir: path.join(project, "app/routes"),
      }

      expect(outputDirectoryErrors({ ...input, outDir: "site" })).toStrictEqual([
        expect.stringContaining("is the public folder"),
      ])
      expect(outputDirectoryErrors({ ...input, outDir: "site/new/build" })).toStrictEqual([
        expect.stringContaining("is inside the public folder"),
      ])
      expect(outputDirectoryErrors({ ...input, outDir: "build" })).toStrictEqual([])

      // Inside the public folder as written, even though the link leads elsewhere.
      await fs.mkdir(path.join(project, "dist"))
      await fs.symlink(path.join(project, "dist"), path.join(project, "public/out"), "junction")
      expect(outputDirectoryErrors({ ...input, outDir: "public/out" })).toStrictEqual([
        expect.stringContaining("is inside the public folder"),
      ])

      // A build folder below outDir that links to the public folder would be emptied.
      await fs.mkdir(path.join(project, "build"))
      await fs.symlink(path.join(project, "public"), path.join(project, "build/client"), "junction")
      const environmentOutDirs = { client: "build/client", ssr: "build/server" }
      expect(
        outputDirectoryErrors({ ...input, outDir: "build", environmentOutDirs })
      ).toStrictEqual([expect.stringMatching(/^the client build folder .* is the public folder/u)])
    } finally {
      await fs.rm(project, { force: true, recursive: true })
    }
  })

  it("ignores a disabled public folder", () => {
    expect(outputDirectoryErrors({ ...folders, publicDir: "", outDir: "public" })).toStrictEqual([])
  })

  it("throws a config error", () => {
    expect(() => assertOutputDirectory({ ...folders, outDir: "public" })).toThrow(
      /^\[ardo\] Invalid config:\n- outDir "public"/u
    )
  })
})
