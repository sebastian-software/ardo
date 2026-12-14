import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { compileMdxRouteModule } from "./mdx-compile"
import { generateOpenApiDocs } from "./openapi"

let root: string

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), "ardo-openapi-"))
  await fs.mkdir(path.join(root, "app", "routes"), { recursive: true })
})

afterEach(async () => {
  vi.restoreAllMocks()
  await fs.rm(root, { force: true, recursive: true })
})

async function generate(spec: object) {
  await fs.writeFile(path.join(root, "openapi.json"), JSON.stringify(spec))
  return generateOpenApiDocs({
    config: { spec: "openapi.json" },
    root,
    routesDir: path.join(root, "app", "routes"),
  })
}

async function readPage(page: string): Promise<string> {
  return fs.readFile(path.join(root, "app", "routes", "api", page), "utf8")
}

function compilePage(source: string): string {
  return compileMdxRouteModule({
    format: "md",
    id: "page.md",
    markdownConfig: undefined,
    source,
  }).code
}

describe("generateOpenApiDocs", () => {
  it("inherits path parameters independently for each operation and overrides by name and location", async () => {
    await generate({
      openapi: "3.1.0",
      paths: {
        "/pets/{id}": {
          parameters: [
            { name: "id", in: "path", required: true, description: "Shared {id} < 10" },
            { name: "filter", in: "query", description: "Shared filter" },
          ],
          get: {
            parameters: [
              { name: "id", in: "path", required: true, description: "GET id" },
              { name: "filter", in: "header", description: "Header filter" },
            ],
          },
          post: { parameters: [{ name: "body", in: "query", description: "POST only" }] },
          delete: {},
        },
      },
    })

    const get = await readPage("endpoints/get-pets-id.md")
    expect(get).toContain(
      "- `filter` (query): Shared filter\n- `id` (path, required): GET id\n- `filter` (header): Header filter"
    )
    expect(get).not.toContain("Shared {id}")
    const post = await readPage("endpoints/post-pets-id.md")
    expect(post).toContain(
      "- `id` (path, required): Shared {id} < 10\n- `filter` (query): Shared filter\n- `body` (query): POST only"
    )
    expect(post).not.toContain("GET id")
    const del = await readPage("endpoints/delete-pets-id.md")
    expect(del).toContain("Shared {id} < 10")
    expect(del).not.toContain("POST only")
    expect(compilePage(post)).toContain('{" (path, required): Shared {id} "}{"<"}{" 10"}')
  })

  it("generates distinct GET and TRACE pages while excluding path metadata", async () => {
    const { pageCount } = await generate({
      openapi: "3.0.3",
      paths: {
        "/pets": {
          summary: "Path metadata",
          parameters: [{ name: "filter", in: "query" }],
          get: { summary: "List pets" },
          trace: { summary: "Trace pets" },
        },
      },
    })

    expect(pageCount).toBe(3)
    await expect(readPage("endpoints/get-pets.md")).resolves.toContain("List pets")
    await expect(readPage("endpoints/trace-pets.md")).resolves.toContain("Trace pets")
    const index = await readPage("index.md")
    expect(index).toContain("[`GET /pets`](/api/endpoints/get-pets)")
    expect(index).toContain("[`TRACE /pets`](/api/endpoints/trace-pets)")
    expect(index).not.toContain("Path metadata")
  })

  it("generates static reference routes from a local YAML spec", async () => {
    await fs.writeFile(
      path.join(root, "openapi.yaml"),
      "openapi: 3.1.0\ninfo:\n  title: Pets\npaths:\n  /pets:\n    get:\n      tags: [Pets]\n      summary: List pets\n      responses:\n        '200':\n          description: OK\n"
    )
    await expect(
      generateOpenApiDocs({
        config: { spec: "openapi.yaml" },
        root,
        routesDir: path.join(root, "app", "routes"),
      })
    ).resolves.toMatchObject({ pageCount: 2, spec: { fileName: "openapi.yaml" } })
    await expect(
      fs.readFile(path.join(root, "app", "routes", "api", "pets", "get-pets.md"), "utf8")
    ).resolves.toContain("# GET /pets")
    const operation = await fs.readFile(path.join(root, "app/routes/api/pets/get-pets.md"), "utf8")
    expect(operation).toContain("contentWidth: page")
    expect(operation).toContain("editLink: false")
    expect(operation).toContain("lastUpdated: false")
  })

  it("renders spec text with MDX syntax literally", async () => {
    await generate({
      info: { description: 'Accepts {"a": 1} and <b>tags</b>.', title: "Pets <v1> {beta}" },
      openapi: "3.1.0",
      paths: {
        "/pets/{petId}": {
          get: {
            description: "unused",
            parameters: [{ description: "Id like {id} < 10", in: "path", name: "petId" }],
            responses: { "200": { description: "A Map<string, Pet>" } },
            summary: "returns List<Pet>",
            tags: ["Pets"],
          },
        },
      },
    })

    const index = compilePage(await readPage("index.md"))
    expect(index).toContain('"title":"Pets <v1> {beta}"')
    expect(index).toContain('{"Accepts {\\"a\\": 1} and "}{"<"}{"b>tags"}')

    const operation = compilePage(await readPage("pets/get-pets-petid.md"))
    expect(operation).toContain('"title":"GET /pets/{petId}"')
    // Outside the frontmatter string, `{petId}` would be a JSX expression.
    expect(operation).not.toMatch(/\{petId\}(?!")/u)
    expect(operation).toContain('{"returns List"}{"<"}{"Pet>"}')
    expect(operation).toContain('{": A Map"}{"<"}{"string, Pet>"}')
    expect(operation).toContain('{" (path): Id like {id} "}{"<"}{" 10"}')
  })

  it("treats spec prose starting with import and export as text", async () => {
    await generate({
      openapi: "3.1.0",
      paths: {
        "/pets": { get: { summary: "import examples from the old API\n\nexport options" } },
      },
    })
    const code = compilePage(await readPage("endpoints/get-pets.md"))
    expect(code).toContain('{"import examples from the old API"}')
    expect(code).toContain('{"export options"}')
  })

  it("keeps Markdown formatting and code in spec descriptions", async () => {
    await generate({
      openapi: "3.0.3",
      paths: {
        "/pets": {
          get: {
            summary:
              'Returns `List<Pet>` as **JSON**, escaped \\{ and \\\\{x}.\n\n```json\n{"a": <b>}\n```',
          },
        },
      },
    })

    const operation = compilePage(await readPage("endpoints/get-pets.md"))
    expect(operation).toContain('<_components.code>{"List<Pet>"}</_components.code>')
    expect(operation).toContain('<_components.strong>{"JSON"}</_components.strong>')
    expect(operation).toContain('{"\\\\"}{"{x}."}')
    expect(operation).toContain('code={"{\\"a\\": <b>}\\n"}')
  })

  it("keeps code byte-identical in blockquotes, lists, and tilde fences", async () => {
    const quoted = '> Example:\n>\n> ~~~json\n> {"id": "<id>"}\n> ~~~'
    const listed = '- Request:\n\n  ```json title="body"\n  {"name": "{name}"}\n  ```'
    const tilde = '~~~~ json {"a": 1}\n<Pet>{x}\n~~~ not a close {y}\n~~~~'
    const inline = "```a{b}``` stays code, {c} does not"
    await generate({
      openapi: "3.1.0",
      paths: {
        "/pets": {
          post: {
            parameters: [{ description: listed, in: "query", name: "filter" }],
            responses: { "200": { description: `Example:\n\n${tilde}` } },
            summary: `${quoted}\n\n${inline}`,
          },
        },
      },
    })

    const source = await readPage("endpoints/post-pets.md")
    expect(source).toContain(quoted)
    expect(source).toContain('  {"name": "{name}"}\n')
    expect(source).toContain(tilde)
    expect(source).toContain(inline)
    const operation = compilePage(source)
    expect(operation).toContain('code={"{\\"id\\": \\"<id>\\"}\\n"}')
    expect(operation).toContain('code={"{\\"name\\": \\"{name}\\"}\\n"}')
    expect(operation).toContain('code={"<Pet>{x}\\n~~~ not a close {y}\\n"}')
    expect(operation).toContain('<_components.code>{"a{b}"}</_components.code>')
  })

  it("gives operations with colliding slugs their own pages", async () => {
    const { pageCount } = await generate({
      openapi: "3.1.0",
      paths: {
        "/pets/{petId}": { get: { summary: "By id" } },
        "/pets/petId": { get: { summary: "Literal" } },
        "/users": {
          get: { operationId: "get_user", summary: "Snake" },
          post: { operationId: "get.user", summary: "Dotted" },
          put: { operationId: "get-user-2", summary: "Taken suffix" },
        },
      },
    })

    expect(pageCount).toBe(6)
    const files = await fs.readdir(path.join(root, "app/routes/api/endpoints"))
    expect([...files].sort()).toStrictEqual([
      "get-pets-petid-2.md",
      "get-pets-petid.md",
      "get-user-2.md",
      "get-user-3.md",
      "get-user.md",
    ])
    await expect(readPage("endpoints/get-pets-petid.md")).resolves.toContain("By id")
    await expect(readPage("endpoints/get-pets-petid-2.md")).resolves.toContain("Literal")
    await expect(readPage("endpoints/get-user-3.md")).resolves.toContain("Dotted")
    const index = await readPage("index.md")
    expect(index).toContain("(/api/endpoints/get-pets-petid-2)")
    expect(index).toContain("(/api/endpoints/get-user-3)")
  })

  it("resolves local $ref parameters, request bodies, and responses", async () => {
    const warn = vi.spyOn(console, "warn").mockReturnValue(undefined)
    await generate({
      openapi: "3.1.0",
      components: {
        parameters: {
          PetId: { name: "petId", in: "path", required: true, description: "Pet id" },
          Limit: { $ref: "#/components/parameters/Paging~1Limit" },
          "Paging/Limit": { name: "limit", in: "query", description: "Page size" },
        },
        requestBodies: {
          Pet: {
            description: "The pet to store",
            required: true,
            content: { "application/json": {}, "application/xml": {} },
          },
        },
        responses: {
          Ok: { description: "Stored pet" },
          NotFound: { description: "No such pet" },
        },
      },
      paths: {
        "/pets/{petId}": {
          parameters: [{ $ref: "#/components/parameters/PetId" }],
          put: {
            parameters: [{ $ref: "#/components/parameters/Limit" }],
            requestBody: { $ref: "#/components/requestBodies/Pet" },
            responses: {
              "200": { $ref: "#/components/responses/Ok" },
              "404": { $ref: "#/components/responses/NotFound", description: "Pet is gone" },
            },
          },
        },
      },
    })

    const page = await readPage("endpoints/put-pets-petid.md")
    expect(page).toContain(
      "## Parameters\n\n- `petId` (path, required): Pet id\n- `limit` (query): Page size\n"
    )
    expect(page).toContain(
      "## Request Body\n\nRequired. The pet to store\n\n- `application/json`\n- `application/xml`\n"
    )
    expect(page).toContain("## Responses\n\n- `200`: Stored pet\n- `404`: Pet is gone\n")
    expect(warn).not.toHaveBeenCalled()
  })

  it("documents top-level properties and keeps valid fields beside an unsupported schema ref", async () => {
    const warn = vi.spyOn(console, "warn").mockReturnValue(undefined)
    await generate({
      openapi: "3.1.0",
      components: {
        schemas: {
          "pet/tag": { type: ["string", "null"], description: "An optional tag." },
        },
      },
      paths: {
        "/pets": {
          post: {
            requestBody: {
              content: {
                "application/json": {
                  schema: {
                    required: ["name"],
                    properties: {
                      name: { type: "string", description: "The <b>name</b>.\nA second line." },
                      tag: { $ref: "#/components/schemas/pet~1tag" },
                      secret: { $ref: "common.yaml#/components/schemas/Secret" },
                    },
                  },
                },
              },
            },
            responses: {
              "200": {
                description: "OK",
                content: { "text/plain": { schema: { type: "string" } } },
              },
            },
          },
        },
      },
    })
    const page = await readPage("endpoints/post-pets.md")
    expect(page).toContain(
      "- `application/json` (`object`)\n  - `name` (`string`, required): The &lt;b>name&lt;/b>. A second line.\n  - `tag` (`string | null`, optional): An optional tag."
    )
    expect(page).toContain("- `200`: OK\n  - `text/plain` (`string`)")
    expect(page).not.toContain("`secret`")
    expect(warn).toHaveBeenCalledOnce()
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('POST /pets request body application/json schema property "secret"')
    )
  })

  it("omits unresolved, external, and circular $refs with a warning", async () => {
    const warn = vi.spyOn(console, "warn").mockReturnValue(undefined)
    await generate({
      openapi: "3.0.3",
      components: {
        parameters: {
          Loop: { $ref: "#/components/parameters/Back" },
          Back: { $ref: "#/components/parameters/Loop" },
          Kept: { name: "kept", in: "query", description: "Kept" },
        },
      },
      paths: {
        "/pets": {
          get: {
            parameters: [
              { $ref: "#/components/parameters/Missing" },
              { $ref: "common.yaml#/components/parameters/Limit" },
              { $ref: "#/components/parameters/Loop" },
              { $ref: "#/components/parameters/Kept" },
            ],
            requestBody: { $ref: "#/components/requestBodies/Missing" },
            responses: { "200": { $ref: "#/components/responses/Missing" } },
          },
        },
      },
    })

    const page = await readPage("endpoints/get-pets.md")
    expect(page).toContain("## Parameters\n\n- `kept` (query): Kept\n")
    expect(page).not.toContain("``")
    expect(page).not.toContain("Request Body")
    expect(page).toContain("## Responses\n\n- `200`: \n")
    const messages = warn.mock.calls.map(([message]) => String(message))
    expect(messages).toStrictEqual([
      '[ardo:openapi] GET /pets parameter: $ref "#/components/parameters/Missing" does not resolve to an object. The entry is omitted.',
      '[ardo:openapi] GET /pets parameter: external $ref "common.yaml#/components/parameters/Limit" is not supported, only local "#/components/..." references are. The entry is omitted.',
      '[ardo:openapi] GET /pets parameter: $ref "#/components/parameters/Loop" is circular. The entry is omitted.',
      '[ardo:openapi] GET /pets request body: $ref "#/components/requestBodies/Missing" does not resolve to an object. The entry is omitted.',
      '[ardo:openapi] GET /pets response 200: $ref "#/components/responses/Missing" does not resolve to an object. The entry is omitted.',
    ])
  })

  it("keeps operations named index or home off the tag's index route", async () => {
    await generate({
      openapi: "3.1.0",
      paths: {
        "/pets": {
          get: { operationId: "index", summary: "Index op" },
          post: { operationId: "Home", summary: "Home op" },
          put: { operationId: "index-2", summary: "Taken suffix" },
        },
      },
    })

    const files = await fs.readdir(path.join(root, "app/routes/api/endpoints"))
    expect([...files].sort()).toStrictEqual(["home-2.md", "index-2.md", "index-3.md"])
    await expect(readPage("endpoints/index-3.md")).resolves.toContain("Index op")
    await expect(readPage("endpoints/home-2.md")).resolves.toContain("Home op")
    const index = await readPage("index.md")
    expect(index).toContain("(/api/endpoints/index-3)")
    expect(index).toContain("(/api/endpoints/home-2)")
    expect(index).not.toMatch(/\(\/api\/endpoints\/(?:index|home)\)/u)
  })

  it("uses tag names for headings and keeps non-ASCII tags apart", async () => {
    await generate({
      openapi: "3.1.0",
      paths: {
        "/users": { get: { tags: ["User Management"] } },
        "/accounts": { get: { tags: ["user-management"] } },
        "/about": { get: { tags: ["Über uns"] } },
        "/orders": { get: { tags: ["注文"] } },
        "/items": { get: { tags: ["商品"] } },
        "/tags": { get: { tags: ["A_*b*"] } },
      },
    })

    const index = await readPage("index.md")
    expect(index).toContain(
      "## User Management\n\n- [`GET /users`](/api/user-management/get-users)"
    )
    expect(index).toContain("## user-management\n\n- [`GET /accounts`](/api/user-management-2/")
    expect(index).toContain("## Über uns\n\n- [`GET /about`](/api/uber-uns/get-about)")
    expect(index).toContain("## A\\_\\*b\\*\n")
    const nonLatin = [...index.matchAll(/\]\(\/api\/(tag-[0-9a-f]{8})\/get-(orders|items)\)/gu)]
    expect(nonLatin).toHaveLength(2)
    expect(nonLatin[0]?.[1]).not.toBe(nonLatin[1]?.[1])
    expect(index).toContain("## 注文\n")
    expect(index).toContain("## 商品\n")
  })

  it("orders operations independently of the locale", async () => {
    vi.spyOn(String.prototype, "localeCompare").mockImplementation(() => {
      throw new Error("locale-dependent comparison")
    })
    await generate({
      openapi: "3.1.0",
      paths: {
        "/b": { get: { tags: ["a"] } },
        "/a": { get: { tags: ["a-b"] } },
      },
    })

    const index = await readPage("index.md")
    expect(index.indexOf("## a-b")).toBeLessThan(index.indexOf("## a\n"))
  })
})
