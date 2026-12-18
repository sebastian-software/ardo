import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import type { ApiDeclaration } from "./types"

import { generateDeclarationDocs } from "./generator"
import { resolveApiLabels } from "./labels"
import { apiPageDescription } from "./page-description"
import { renderDeclarationDocs } from "./renderer-project"
import { renderToStaticMarkup } from "react-dom/server"
import { ArdoDocumentProvider, ArdoHead } from "../runtime/document"

let temporary: string
beforeEach(async () => {
  temporary = await fs.mkdtemp(path.join(os.tmpdir(), "ardo-api-description-"))
})
afterEach(async () => {
  await fs.rm(temporary, { recursive: true, force: true })
})

/** A JSDoc comment with these lines, as a source file spells it. */
const jsdoc = (text: string) =>
  ["/**", ...text.split("\n").map((line) => ` * ${line}`.trimEnd()), " */"].join("\n")

/**
 * The description and body of each generated page, for functions documented by these summaries.
 * The summaries go through the real comment parser and page renderer.
 */
async function generate(summaries: Record<string, string>, declarations = "") {
  const source = [
    declarations,
    ...Object.entries(summaries).map(
      ([name, summary]) =>
        `${summary === "" ? "" : jsdoc(summary)}\nexport declare function ${name}(): void;`
    ),
  ].join("\n\n")
  const entry = path.join(temporary, "index.d.ts")
  await fs.writeFile(entry, source)
  const { pages } = await generateDeclarationDocs({ entryPoints: [entry] }, temporary)
  return (name: string) => {
    const page = pages.find((item) => item.path === `functions/${name.toLowerCase()}.md`)
    return { description: page?.frontmatter.description, content: page?.content ?? "" }
  }
}

describe("API page descriptions from source comments", () => {
  it("use the first sentence of the summary as the page shows it, in plain text", async () => {
    const page = await generate({
      plain: "General-purpose documentation card. Use it for links.",
      linked:
        "Renders a {@link ArdoLink | link}, e.g. to [the guide](/guide), with `href`.\nNext line.",
      emphasis: "**Experimental. This API may change.**",
      list: "1. Parse the files.\n2. Render them.",
      reference:
        "See [the guide][guide] for details. Then more.\n\n[guide]: https://example.test/guide",
      markup: "See [Foo](https://example.test/a_(b)) and *this* <em>feature</em>.",
      fenced: "```ts\nexample()\n\nmore()\n```\n\nRuns the example.",
    })
    expect(page("plain").description).toBe("General-purpose documentation card.")
    expect(page("linked").description).toBe("Renders a link, e.g. to the guide, with href.")
    // The closing emphasis is outside the first sentence; converting first keeps it whole.
    expect(page("emphasis").description).toBe("Experimental.")
    // A list marker is not a sentence; the first item's text is.
    expect(page("list").description).toBe("Parse the files.")
    // The definition in a later paragraph resolves the reference link.
    expect(page("reference").description).toBe("See the guide for details.")
    // The page escapes tags in comment prose, so it shows `<em>` as written.
    expect(page("markup").description).toBe("See Foo and this <em>feature</em>.")
    expect(page("fenced").description).toBe("Runs the example.")
  })

  it("keep generics and code as written, and let no code end a sentence", async () => {
    const page = await generate({
      generic: "Returns a Promise<string> or Promise<number>. Then more.",
      dots: "Returns the `.` or `..` entry of a directory. Then more.",
      lowercase:
        "What a publication route module's `meta` export receives. `defaults` are the descriptors.",
    })
    expect(page("generic").content).toContain("Returns a Promise&lt;string> or Promise&lt;number>.")
    expect(page("generic").description).toBe("Returns a Promise<string> or Promise<number>.")
    expect(page("dots").description).toBe("Returns the . or .. entry of a directory.")
    // A sentence that starts with code, and so in lowercase, is still a new sentence.
    expect(page("lowercase").description).toBe(
      "What a publication route module's meta export receives."
    )
  })

  it("end the first sentence at its full stop, not at a common abbreviation", async () => {
    const page = await generate({
      eg: "Supports e.g. JSON and YAML. Also TOML.",
      many: "Reads files, i.e. Markdown, MDX, etc. and cf. the guide vs. others.",
      quoted: 'Says "done." Then more.',
    })
    expect(page("eg").description).toBe("Supports e.g. JSON and YAML.")
    expect(page("many").description).toBe(
      "Reads files, i.e. Markdown, MDX, etc. and cf. the guide vs. others."
    )
    expect(page("quoted").description).toBe('Says "done."')
  })

  it("show an indented first line as the page does: as prose", async () => {
    const page = await generate({ indented: "    indented();\n\nRuns the indented example." })
    // The comment parser trims the first line's indentation.
    expect(page("indented").content).toMatch(/\nindented\(\);\n\nRuns the indented example\./u)
    expect(page("indented").description).toBe("indented();")
  })

  it("stay within 160 characters, cut at a word and never inside a character", async () => {
    const longName = `veryLongName${"Segment".repeat(25)}`
    const page = await generate({
      words: `${"word ".repeat(60).trim()}.`,
      emoji: `${"x".repeat(158)}😀😀 tail.`,
      [longName]: "",
    })
    const words = String(page("words").description)
    expect([...words].length).toBeLessThanOrEqual(160)
    expect(words).toMatch(/word…$/u)
    const emoji = String(page("emoji").description)
    expect(emoji).toBe(`${"x".repeat(158)}😀…`)
    // A lone surrogate is half of an emoji.
    expect(emoji).not.toMatch(/\p{Cs}/u)
    const fallback = String(page(longName).description)
    expect([...fallback].length).toBeLessThanOrEqual(160)
    expect(fallback).toMatch(/^API reference for veryLongNameSegment.*…$/u)
  })
})

/** The head HTML Ardo renders for a page with this meta description. */
function head(description: string | undefined): string {
  const value = {
    meta: [{ name: "description", content: String(description) }],
    stylesheets: [],
    modulePreloads: [],
  }
  return renderToStaticMarkup(
    <ArdoDocumentProvider value={value}>
      <ArdoHead />
    </ArdoDocumentProvider>
  )
}

describe("API page descriptions with code and links", () => {
  it("cut before a code span that does not fit, and fall back when nothing else is left", async () => {
    const page = await generate({
      longCode: `Returns ${"the value ".repeat(13)}\`Record<Key, ReadonlyArray<string>>\`.`,
      onlyCode: `\`${"x".repeat(200)}\`.`,
    })
    expect(page("longCode").description).toBe(`Returns ${"the value ".repeat(13).trim()}…`)
    expect(page("onlyCode").description).toBe("API reference for onlyCode.")
  })

  it("trim only prose before the ellipsis, and fall back for blank or very long input", async () => {
    const page = await generate({
      keptCode: `Reads \`foo/..\` \`${"y".repeat(150)}\`.`,
      blank: "` `",
      huge: "x".repeat(130_000),
    })
    // The kept code span ends in dots; only prose punctuation is trimmed before the ellipsis.
    expect(page("keptCode").description).toBe("Reads foo/..…")
    expect(page("blank").description).toBe("API reference for blank.")
    expect(page("huge").description).toBe(`${"x".repeat(159)}…`)
  })

  it("read linked names as the page body shows their labels, escaped once in the meta tag", async () => {
    const page = await generate(
      { generic: "Returns {@link Foo | Foo<T>}.", bold: "Use {@link Foo | **Foo**}." },
      "/** A documented class. */\nexport declare class Foo<T> {}"
    )
    // The body links both labels, so the reader sees `Foo<T>` and a bold `Foo`.
    expect(page("generic").content).toMatch(/\[Foo&lt;T>\]\([^)]+\)/u)
    expect(page("generic").description).toBe("Returns Foo<T>.")
    expect(page("bold").description).toBe("Use Foo.")
    expect(head(page("generic").description)).toBe(
      '<meta name="description" content="Returns Foo&lt;T&gt;."/>'
    )
    expect(head(page("bold").description)).toBe('<meta name="description" content="Use Foo."/>')
  })
})

describe("API page description labels", () => {
  it("fall back to a localized line without a summary", () => {
    const comment = { description: "", tags: [] }
    expect(apiPageDescription("ArdoCard", comment, { labels: resolveApiLabels("de") })).toBe(
      "API-Referenz für ArdoCard."
    )
    expect(apiPageDescription("ArdoCard", comment, { labels: resolveApiLabels("fr") })).toBe(
      "Référence de l’API de ArdoCard."
    )
    expect(apiPageDescription("ArdoCard", comment, { labels: resolveApiLabels("es") })).toBe(
      "Referencia de la API de ArdoCard."
    )
    // Labels a site supplies in full, written before this label existed, still work.
    const custom = { ...resolveApiLabels("en"), pageDescription: undefined }
    expect(apiPageDescription("ArdoCard", comment, { labels: custom })).toBe(
      "API reference for ArdoCard."
    )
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
