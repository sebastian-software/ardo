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
  it.each(["build", "dist/site", "../site"])("accepts outDir %s", (outDir) => {
    expect(outputDirectoryErrors({ ...folders, outDir })).toStrictEqual([])
  })

  it.each([
    { outDir: "public", folder: "public folder", relation: "is" },
    { outDir: "public/site", folder: "public folder", relation: "is inside" },
    { outDir: "app/routes/build", folder: "routes folder", relation: "is inside" },
    { outDir: "app", folder: "routes folder", relation: "contains" },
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

  it("ignores a disabled public folder", () => {
    expect(outputDirectoryErrors({ ...folders, publicDir: "", outDir: "public" })).toStrictEqual([])
  })

  it("throws a config error", () => {
    expect(() => assertOutputDirectory({ ...folders, outDir: "public" })).toThrow(
      /^\[ardo\] Invalid config:\n- outDir "public"/u
    )
  })
})
