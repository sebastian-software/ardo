import { execFileSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { createTestProject } from "./project"

const projects: string[] = []
afterAll(() => {
  for (const project of projects) fs.rmSync(project, { recursive: true, force: true })
})

function createProject() {
  const root = createTestProject("openapi")
  projects.push(root)
  return root
}

function buildProject(root: string) {
  execFileSync("pnpm", ["--config.verifyDepsBeforeRun=false", "exec", "ardo", "build"], {
    cwd: root,
    stdio: "pipe",
    timeout: 120_000,
  })
  return (file: string) => fs.readFileSync(path.join(root, "build", "client", file), "utf8")
}

describe("OpenAPI fixture build", () => {
  it("publishes the YAML spec and includes request and response schemas in HTML and Markdown", () => {
    const root = createProject()
    const read = buildProject(root)
    expect(read("openapi.yaml")).toBe(fs.readFileSync(path.join(root, "openapi.yaml"), "utf8"))
    expect(read("api/index.html")).toContain('href="/openapi.yaml"')
    expect(read("api.md")).toContain("https://pets.example/openapi.yaml")
    expect(read("llms.txt")).toContain("[OpenAPI specification](https://pets.example/openapi.yaml)")
    expect(JSON.parse(read(".well-known/ard.json"))).toMatchObject({
      entries: expect.arrayContaining([
        {
          identifier: "urn:air:pets.example:docs:openapi",
          displayName: "OpenAPI example OpenAPI specification",
          type: "application/yaml",
          url: "https://pets.example/openapi.yaml",
          representativeQueries: [expect.any(String), expect.any(String)],
        },
      ]),
    })

    const operation = read("api/pets/createpet/index.html")
    expect(operation).toContain("<code>name</code> (<code>string</code>, required)")
    expect(operation).toContain("<code>tag</code> (<code>string</code>, optional)")
    expect(operation).toContain("<code>id</code> (<code>integer</code>, required)")
    const fields = [
      "`name` (`string`, required): The pet's name.",
      "`tag` (`string`, optional): A label for the pet.",
      "`id` (`integer`, required): The assigned pet ID.",
    ]
    for (const file of ["api/pets/createpet.md", "llms-full.txt"]) {
      for (const field of fields) expect(read(file)).toContain(field)
    }
    const arrayResponse = read("api/endpoints/get-pets.md")
    expect(arrayResponse).toContain("`array of object`")
    expect(arrayResponse).toContain(fields[2])
  }, 130_000)

  it("publishes a JSON spec at the configured base path", () => {
    const root = createProject()
    const spec = '{ "openapi": "3.1.0", "info": { "title": "JSON API" }, "paths": {} }\n'
    fs.mkdirSync(path.join(root, "specs"))
    fs.writeFileSync(path.join(root, "specs", "pets.json"), spec)
    fs.writeFileSync(
      path.join(root, "ardo.config.ts"),
      `import { defineArdoConfig } from "ardo/config"
export default defineArdoConfig({
  title: "JSON API", siteUrl: "https://pets.example", base: "/docs/",
  trailingSlash: true, openapi: { spec: "specs/pets.json", out: "reference/rest" },
  versioning: { current: "v1", versions: [{ id: "v1", path: "/v1/" }] },
})
`
    )
    const read = buildProject(root)
    expect(read("openapi.json")).toBe(spec)
    expect(read("v1/openapi.json")).toBe(spec)
    expect(read("v1/reference/rest/index.html")).toContain('href="/docs/v1/openapi.json"')
    expect(read("llms.txt")).toContain(
      "[OpenAPI specification](https://pets.example/docs/openapi.json)"
    )
    expect(read("v1/llms.txt")).toContain(
      "[OpenAPI specification](https://pets.example/docs/openapi.json)"
    )
  }, 130_000)
})
