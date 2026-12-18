import { describe, expect, it } from "vitest"

import type { ApiDeclaration, ApiProperty, ApiSignature } from "./types"

import { renderDeclarationDocs } from "./renderer-project"

const noComment = { description: "", tags: [] }

function signature(description = ""): ApiSignature {
  return {
    text: "(config: Config) => Config",
    parameters: [{ name: "config", type: "Config", optional: false, rest: false, description }],
    returnType: "Config",
    comment: noComment,
  }
}

function property(name: string, comment: ApiDeclaration["comment"]): ApiProperty {
  return {
    name,
    kind: "property",
    type: "string",
    optional: true,
    readonly: false,
    static: false,
    comment,
    signatures: [],
  }
}

function render(item: Partial<ApiDeclaration>): string {
  const declaration: ApiDeclaration = {
    name: "defineConfig",
    kind: "function",
    signature: "function defineConfig(config: Config): Config",
    comment: noComment,
    signatures: [signature()],
    properties: [],
    propertiesComplete: true,
    source: { file: "src/index.ts", line: 1 },
    ...item,
  }
  const page = renderDeclarationDocs([declaration], "api-reference", { title: "API" }).find(
    (entry) => entry.path !== "index.md"
  )
  return page?.content ?? ""
}

describe("renderDeclarationDocs", () => {
  it("puts the sections of a single function signature directly under the title", () => {
    const page = render({
      comment: { description: "Defines a config.", tags: [{ name: "example", text: "x()" }] },
    })

    expect(page).toContain("\n## Example\n")
    expect(page).toContain("\n## Parameters\n")
    expect(page).toContain("\n## Returns\n")
    expect(page).not.toContain("###")
  })

  it("nests the sections of overloads under their own heading", () => {
    const page = render({ signatures: [signature(), signature()] })

    expect(page).toContain("## Overload")
    expect(page).toContain("\n### Parameters\n")
  })

  it("leaves out the description column when no parameter has one", () => {
    expect(render({})).toContain("| Name | Type | Required |\n| --- | --- | --- |\n")
    expect(render({ signatures: [signature("The site config.")] })).toContain(
      "| Name | Type | Required | Description |"
    )
  })

  it("keeps tag names in prose from turning into JSX", () => {
    const page = render({
      comment: {
        description: "Renders a <div> around `<code>` and links to <https://ardo-docs.dev>.",
        tags: [],
      },
    })

    expect(page).toContain(
      "Renders a &lt;div> around `<code>` and links to <https://ardo-docs.dev>."
    )
  })

  it("renders @since, @throws, and @see with resolved links", () => {
    const page = render({
      comment: {
        description: "Defines a config.",
        tags: [
          { name: "since", text: "2.1.0" },
          { name: "throws", text: "{TypeError} When the config is\nnot an object." },
          { name: "throws", text: "When the file is missing." },
          { name: "example", text: "defineConfig({})" },
          { name: "see", text: "{@link Config | the config type}" },
          { name: "see", text: "Config" },
          { name: "see", text: "defineConfig" },
          { name: "see", text: "https://ardo-docs.dev/guide" },
          { name: "see", text: "The configuration guide." },
        ],
      },
    })

    expect(page).toContain("Defines a config.\n\nAdded in 2.1.0.\n")
    expect(page).toContain(
      "## Throws\n\n- ` TypeError `: When the config is not an object.\n- When the file is missing.\n"
    )
    expect(page.indexOf("## Throws")).toBeLessThan(page.indexOf("## Example"))
    expect(page.indexOf("## Example")).toBeLessThan(page.indexOf("## See also"))
    expect(page).toContain(
      [
        "## See also",
        "",
        "- ` the config type `",
        "- ` Config `",
        "- [` defineConfig `](/api-reference/functions/defineconfig)",
        "- <https://ardo-docs.dev/guide>",
        "- The configuration guide.",
      ].join("\n")
    )
  })

  it("moves property examples and fenced description code below the table", () => {
    const page = render({
      name: "Options",
      kind: "interface",
      signature: "interface Options",
      signatures: [],
      properties: [
        property("label", {
          description: "Visible label.",
          tags: [
            { name: "example", text: "label: 'Save'" },
            { name: "since", text: "1.2" },
            { name: "see", text: "{@link Options}" },
          ],
        }),
        property("format", {
          description: "Formats the value:\n```ts\nformat: (value) => value.trim()\n```",
          tags: [],
        }),
      ],
    })

    expect(page).toContain(
      "| ` label ` | ` string ` | No | Visible label. Added in 1.2. See [Options](/api-reference/interfaces/options). |"
    )
    expect(page).toContain("| ` format ` | ` string ` | No | Formats the value: |")
    expect(page).not.toContain("<br />")
    expect(page).toContain("### ` label ` example\n\n```ts\nlabel: 'Save'\n```\n")
    expect(page).toContain(
      "### ` format ` example\n\n```ts\nformat: (value) => value.trim()\n```\n"
    )
  })
})

it("links repeated component props to the complete exported type without losing specialized docs", () => {
  const config: ApiDeclaration = {
    name: "Config",
    kind: "interface",
    signature: "interface Config { size?: string }",
    comment: noComment,
    signatures: [],
    properties: [property("size", noComment)],
    propertiesComplete: true,
    source: { file: "index.ts", line: 1 },
  }
  const component = (name: string): ApiDeclaration => ({
    ...config,
    kind: "component",
    name,
    signatures: [signature()],
  })
  const pages = renderDeclarationDocs(
    [
      config,
      component("One"),
      component("Two"),
      {
        ...component("Three"),
        properties: [property("size", { description: "Only for Three", tags: [] })],
      },
    ],
    "api",
    { title: "API" }
  )
  const read = (name: string) => pages.find((page) => page.path === `${name}.md`)?.content
  expect(read("interfaces/config")).toContain("## Properties")
  for (const name of ["components/one", "components/two"]) {
    expect(read(name)).toContain("## Props")
    expect(read(name)).toContain("/api/interfaces/config")
    expect(read(name)).not.toContain("| Name |")
  }
  expect(read("components/three")).toContain("Only for Three")
})

function apiDeclaration(name: string, kind: ApiDeclaration["kind"]): ApiDeclaration {
  return {
    name,
    kind,
    signature: `function ${name}(): void`,
    comment: noComment,
    signatures: [signature()],
    properties: [],
    propertiesComplete: true,
    source: { file: "src/index.ts", line: 1 },
  }
}

it("keeps top-level declarations named index or home off their category page", () => {
  const pages = renderDeclarationDocs(
    [
      apiDeclaration("index", "function"),
      apiDeclaration("home", "function"),
      apiDeclaration("Index", "interface"),
      apiDeclaration("index", "namespace"),
    ],
    "api-reference",
    { title: "API" }
  )

  expect(pages.map((page) => page.path)).toStrictEqual([
    "index.md",
    "functions/index-export.md",
    "functions/home-export.md",
    "interfaces/index-export.md",
    "namespaces/index/index.md",
  ])
})
