import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import type { ApiDeclaration } from "./types"

import { generateDeclarationDocs } from "./generator"
import { resolveApiLabels } from "./labels"
import { apiPageDescription } from "./page-description"
import { renderDeclarationDocs } from "./renderer-project"

const describeComment = (description: string) =>
  apiPageDescription("ArdoCard", { description, tags: [] }, resolveApiLabels("en"))

describe("API page descriptions", () => {
  it("use the first sentence of the summary as plain text", () => {
    expect(describeComment("General-purpose documentation card. Use it for links.")).toBe(
      "General-purpose documentation card."
    )
    expect(
      describeComment(
        "Renders a {@link ArdoLink | link}, e.g. to [the guide](/guide), with `href`.\nNext line."
      )
    ).toBe("Renders a link, e.g. to the guide, with href.")
    expect(describeComment("Requires **v1.2** or later.\n\nDetails follow here.")).toBe(
      "Requires v1.2 or later."
    )
    expect(describeComment("```ts\nexample()\n```\n\nRuns the example.")).toBe("Runs the example.")
  })

  it("end the first sentence at its full stop, not at a common abbreviation", () => {
    expect(describeComment("Supports e.g. JSON and YAML. Also TOML.")).toBe(
      "Supports e.g. JSON and YAML."
    )
    expect(
      describeComment("Reads files, i.e. Markdown, MDX, etc. and cf. the guide vs. others.")
    ).toBe("Reads files, i.e. Markdown, MDX, etc. and cf. the guide vs. others.")
    // A following sentence that starts with code, and so in lowercase, is still a new sentence.
    expect(
      describeComment(
        "What a publication route module's `meta` export receives. `defaults` are the descriptors."
      )
    ).toBe("What a publication route module's meta export receives.")
    expect(describeComment('Says "done." Then more.')).toBe('Says "done."')
  })

  it("leave out Markdown syntax and code blocks, and keep tags as the page shows them", () => {
    // The page escapes tags in comment prose, so it shows `<em>` as written.
    expect(
      describeComment("See [Foo](https://example.test/a_(b)) and *this* <em>feature</em>.")
    ).toBe("See Foo and this <em>feature</em>.")
    expect(describeComment("```ts\nexample()\n\nmore()\n```\n\nRuns the example.")).toBe(
      "Runs the example."
    )
    expect(describeComment("Use {@link Foo} here.")).toBe("Use Foo here.")
  })

  it("shorten a long first sentence at a word", () => {
    const description = describeComment(`${"word ".repeat(60).trim()}.`)
    expect([...description].length).toBeLessThanOrEqual(160)
    expect(description).toMatch(/word…$/u)
  })

  it("never cut a character in two", () => {
    const description = describeComment(`${"x".repeat(158)}😀😀 tail.`)
    expect([...description]).toHaveLength(160)
    expect(description).toBe(`${"x".repeat(158)}😀…`)
    // A lone surrogate is half of an emoji.
    expect(description).not.toMatch(/\p{Cs}/u)
  })

  it("keep the fallback for a long name within the limit", () => {
    const name = `Namespace.${"VeryLongName".repeat(20)}`
    const long = apiPageDescription(name, { description: "", tags: [] }, resolveApiLabels("en"))
    expect([...long].length).toBeLessThanOrEqual(160)
    expect(long).toMatch(/^API reference for Namespace\.VeryLongName.*…$/u)
  })

  it("fall back to a localized line without a summary", () => {
    expect(describeComment("")).toBe("API reference for ArdoCard.")
    const comment = { description: "", tags: [] }
    expect(apiPageDescription("ArdoCard", comment, resolveApiLabels("de"))).toBe(
      "API-Referenz für ArdoCard."
    )
    expect(apiPageDescription("ArdoCard", comment, resolveApiLabels("fr"))).toBe(
      "Référence de l’API de ArdoCard."
    )
    expect(apiPageDescription("ArdoCard", comment, resolveApiLabels("es"))).toBe(
      "Referencia de la API de ArdoCard."
    )
    // Labels a site supplies in full, written before this label existed, still work.
    const custom = { ...resolveApiLabels("en"), pageDescription: undefined }
    expect(apiPageDescription("ArdoCard", comment, custom)).toBe("API reference for ArdoCard.")
  })

  it("describe the index page in its language", () => {
    const declaration = {
      name: "read",
      kind: "function",
      signature: "function read(): number",
      comment: { description: "", tags: [] },
      signatures: [],
      properties: [],
      propertiesComplete: true,
      source: { file: "src/index.ts", line: 1 },
    } satisfies ApiDeclaration
    const index = (locale: string) =>
      renderDeclarationDocs([declaration], "api-reference", {
        title: "API",
        labels: resolveApiLabels(locale),
      }).find((page) => page.path === "index.md")?.frontmatter
    expect(index("en")).toMatchObject({
      description: "Every public export, with its signature, parameters, and documentation.",
      lede: false,
    })
    expect(index("de")?.description).toBe(
      "Alle öffentlichen Exporte mit Signatur, Parametern und Dokumentation."
    )
  })

  it("are written to each declaration page without a visible lede", () => {
    const declaration: ApiDeclaration = {
      name: "ArdoCard",
      kind: "component",
      signature: "function ArdoCard(): JSX.Element",
      comment: { description: "General-purpose documentation card.", tags: [] },
      signatures: [],
      properties: [],
      propertiesComplete: true,
      source: { file: "src/index.ts", line: 1 },
    }
    const pages = renderDeclarationDocs([declaration], "api-reference", { title: "API" })
    const page = pages.find((entry) => entry.path !== "index.md")
    expect(page?.frontmatter).toMatchObject({
      title: "ArdoCard",
      description: "General-purpose documentation card.",
      lede: false,
    })
  })
})

describe("API page descriptions from source comments", () => {
  let temporary: string
  beforeEach(async () => {
    temporary = await fs.mkdtemp(path.join(os.tmpdir(), "ardo-api-description-"))
  })
  afterEach(async () => {
    await fs.rm(temporary, { recursive: true, force: true })
  })

  /** The description and body of each generated page, from comments in a declaration file. */
  async function generate(comments: Record<string, string>) {
    const source = Object.entries(comments)
      .map(([name, comment]) => `${comment}\nexport declare function ${name}(): void;`)
      .join("\n\n")
    const entry = path.join(temporary, "index.d.ts")
    await fs.writeFile(entry, source)
    const { pages } = await generateDeclarationDocs({ entryPoints: [entry] }, temporary)
    return (name: string) => {
      const page = pages.find((item) => item.path === `functions/${name.toLowerCase()}.md`)
      return { description: page?.frontmatter.description, content: page?.content ?? "" }
    }
  }

  it("match the summary the page shows", async () => {
    const page = await generate({
      generic: "/** Returns a Promise<string> or Promise<number>. Then more. */",
      dots: "/** Returns the `.` or `..` entry of a directory. Then more. */",
      indented: ["/**", " *     indented();", " *", " * Runs the indented example.", " */"].join(
        "\n"
      ),
    })
    // Generics and element names in prose are escaped on the page and survive as text.
    expect(page("generic").content).toContain("Returns a Promise&lt;string> or Promise&lt;number>.")
    expect(page("generic").description).toBe("Returns a Promise<string> or Promise<number>.")
    // A full stop inside inline code does not end the sentence.
    expect(page("dots").description).toBe("Returns the . or .. entry of a directory.")
    // The comment parser trims the first line's indentation, so the page shows it as prose.
    expect(page("indented").content).toMatch(/\nindented\(\);\n\nRuns the indented example\./u)
    expect(page("indented").description).toBe("indented();")
  })
})
