import { prepareDocument } from "ferromark"
import fs from "node:fs/promises"
import { describe, expect, it } from "vitest"

import { stripMdxSyntaxOutsideCodeFences } from "./llms-mdx-strip"

describe("LLM Markdown projection", () => {
  it("uses the site's enabled heading syntax during MDX projection", () => {
    const output = stripMdxSyntaxOutsideCodeFences("## Überschrift {#stable}\n\nText.", undefined, {
      markdown: { headingAttributes: true },
    })
    expect(output).toContain("Überschrift")
    expect(output).toContain("Text.")
  })

  it("removes authored ESM while keeping unknown JSX, static text, and hyperlinks", () => {
    const input =
      'import { Demo } from "./demo"\n\nexport const value = 1\n\n# Guide\n\n<Demo>\nKeep [this guide](/guide/start).\n</Demo>\n\n`<Demo />`\n'
    const result = stripMdxSyntaxOutsideCodeFences(input, "Guide")
    expect(result).toContain("Keep [this guide](/guide/start).")
    expect(result).toContain("`<Demo />`")
    expect(result).not.toContain("import { Demo }")
    expect(result).not.toContain("export const")
    expect(result).not.toContain("# Guide")
    expect(result).toContain("\n<Demo>")
  })

  it.each([
    { marker: "`", other: "~" },
    { marker: "~", other: "`" },
  ])(
    "preserves $marker fences and ignores shorter, other-marker, or non-closing runs",
    ({ marker, other }) => {
      const code = [
        `${marker.repeat(4)}mdx`,
        'import { ArdoLink } from "ardo/ui"',
        `${marker.repeat(3)}tsx`,
        '<ArdoLink to="/guide/start">[Example](/guide/start)</ArdoLink>  ',
        "",
        "",
        marker.repeat(3),
        other.repeat(4),
        `${marker.repeat(4)}not-a-closing-fence`,
        "export const example = true",
        marker.repeat(5),
      ].join("\n")
      const result = stripMdxSyntaxOutsideCodeFences(`${code}\n\n<Demo>After the fence.</Demo>`)
      expect(result).toContain(code)
      expect(result).toContain("After the fence.")
      expect(result).toContain("<Demo>After")
    }
  )

  it("preserves indented code and inline code containing import or JSX syntax", () => {
    const code =
      '    import { Demo } from "./demo"\n    <Demo />  \n\n`import { Demo }` and ``<Demo text="`" />``'
    expect(stripMdxSyntaxOutsideCodeFences(code)).toBe(code)
  })

  it.each(["markdown", "troubleshooting"])(
    "preserves every highlighted code example in the actual %s guide",
    async (name) => {
      const source = await fs.readFile(
        new URL(`../../../../docs/app/content/guide/${name}.mdx`, import.meta.url),
        "utf8"
      )
      const original = prepareDocument(source, { format: "mdx" })
      const projected = prepareDocument(stripMdxSyntaxOutsideCodeFences(source), { format: "mdx" })
      expect(projected.metadata.codeBlocks.filter((block) => block.language != null)).toStrictEqual(
        original.metadata.codeBlocks.filter((block) => block.language != null)
      )
    }
  )
})

describe("MDX Markdown exports", () => {
  it("keeps component content, props, and code without evaluating JavaScript", () => {
    const source = [
      'import Demo from "./demo"',
      "",
      'Install <Badge variant="info">Stable</Badge>. <Demo data-key="value">Keep me</Demo>.',
      "",
      '<Warning title="Node &amp; npm required">',
      "  Keep this warning.",
      "</Warning>",
      "",
      '<Card title="Start &amp; Learn" href="/guide/start">',
      "  Install the framework.",
      "</Card>",
      "",
      '<PackageManagers pkg="widget-lib" dev />',
      "",
      '<CodeBlock language="sh" code="widget init --yes" />',
      "",
      "<CodeBlock language=\"text\" code={'one\\ntwo'} />",
      "",
      "<Demo code={getOriginalValue()} />",
    ].join("\n")
    const markdown = stripMdxSyntaxOutsideCodeFences(source)

    expect(markdown).toContain('Install `Stable`. <Demo data-key="value">Keep me</Demo>.')
    expect(markdown).toContain("> [!WARNING]\n> **Node & npm required**\n> Keep this warning.")
    expect(markdown).toContain("[Start & Learn](</guide/start>): Install the framework.")
    expect(markdown).toContain(
      "```bash\nnpm install -D widget-lib\npnpm add -D widget-lib\nyarn add -D widget-lib\nbun add -d widget-lib\n```"
    )
    expect(markdown).toContain("```sh\nwidget init --yes\n```")
    expect(markdown).toContain("```text\none\ntwo\n```")
    expect(markdown).toContain("<Demo code={getOriginalValue()} />")
    expect(markdown).not.toContain("import Demo")
  })

  it("preserves the live examples in the component guide", async () => {
    const source = await fs.readFile(
      new URL("../../../../docs/app/content/guide/components.mdx", import.meta.url),
      "utf8"
    )
    const markdown = stripMdxSyntaxOutsideCodeFences(source, "Components")

    expect(markdown).toContain("**Keep related instructions together**")
    expect(markdown).toContain("[Getting Started](</en/guide/getting-started>)")
    expect(markdown).toContain("[Source repository](<https://github.com/sebastian-software/ardo>)")
    expect(markdown).toContain("**pnpm**\n\n```bash\npnpm add ardo\n```")
    expect(markdown).toContain("**Can I use React components?**")
    expect(markdown).toContain(
      "1. Create a home route in `app/routes`.\n2. Write a guide and link it from the home page."
    )
    expect(markdown).toContain("**Configuration** · **ardo.config.ts**")
    expect(markdown).toContain("| `Archive`")
    expect(markdown).toContain("[Layout & Navigation](/en/guide/layout-and-navigation)")
    expect(markdown).toContain("bun add ardo\n```")
  })

  it("keeps ampersands in Markdown text and leaves code examples byte-for-byte", () => {
    const source = [
      "[Layout & Navigation](/guide/layout)",
      "",
      "| Category | Data & config |",
      "| -------- | ------------- |",
      "| HTML     | `&amp;`       |",
      "",
      "```mdx",
      '<Warning title="&amp;">',
      "  ``` code example",
      "```",
    ].join("\n")

    expect(stripMdxSyntaxOutsideCodeFences(source)).toBe(source)
  })
})
