import { CodeCompiler } from "ferromark"
import { afterEach, describe, expect, it, vi } from "vitest"

import type { MarkdownConfig } from "../config/types"

import { readNativeMarkdownMetadata } from "../markdown/native-metadata"
import { compileMdxRouteModule, compileMdxRouteModuleWithCode } from "./mdx-compile"

afterEach(() => vi.restoreAllMocks())

const compileWithTitle = (title: string) =>
  compileMdxRouteModule({
    source: `---\ntitle: ${title}\n---\n\n# ${title}\n\n## ${title}`,
    markdownConfig: undefined,
    format: "md",
    id: "same.md",
  }).code

function compileStartPage(frontmatterLine: string, pageMarkdownPath?: string): string {
  return compileMdxRouteModule({
    format: "md",
    id: "start.md",
    markdownConfig: undefined,
    pageMarkdownPath,
    source: `---\ntitle: Start\n${frontmatterLine}---\n\n# Start`,
  }).code
}

describe("page Markdown link in the route module", () => {
  it("passes the Markdown file URL to the page data provider", () => {
    expect(compileStartPage("", "/docs/guide/start.md")).toContain(
      'markdownPath={"/docs/guide/start.md"}'
    )
  })

  it("passes no Markdown file URL when the build writes none", () => {
    expect(compileStartPage("")).not.toMatch(/markdownpath/iu)
  })

  it("passes no Markdown file URL to a page with llms: false", () => {
    expect(compileStartPage("llms: false\n", "/docs/guide/start.md")).not.toMatch(/markdownpath/iu)
  })
})

/** The heading levels in a compiled page's outline, for the given `outline` frontmatter. */
function compileOutline(outline: string, markdownConfig?: MarkdownConfig): string {
  const code = compileMdxRouteModule({
    format: "md",
    id: "outline.md",
    markdownConfig,
    source: `---\ntitle: Outline\noutline: ${outline}\n---\n\n## Two\n\n### Three\n\n#### Four`,
  }).code
  const toc = /const _ardoToc = (.*);/u.exec(code)?.[1] ?? "[]"
  return toc.match(/"level":\d/gu)?.join(" ") ?? ""
}

describe("page outline levels", () => {
  it("lists the range a page's outline names", () => {
    expect(compileOutline("[2, 4]")).toBe('"level":2 "level":3 "level":4')
    expect(compileOutline("[3, 4]")).toBe('"level":3 "level":4')
  })

  it("lists only the level a number names", () => {
    expect(compileOutline("3")).toBe('"level":3')
  })

  it("keeps the site's levels for true", () => {
    expect(compileOutline("true")).toBe('"level":2 "level":3')
    expect(compileOutline("true", { toc: { level: [4, 4] } })).toBe('"level":4')
  })
})

describe("prepared route compilation", () => {
  it("prepares once and derives the TOC from the final module heading plan", () => {
    const prepare = vi.spyOn(CodeCompiler.prototype, "prepare")
    const compile = vi.spyOn(CodeCompiler.prototype, "compile")
    const source = "---\ntitle: Café\n---\n\n# Café\n\n## Café\n\n## Café\n\nText[^1]\n\n[^1]: Note"
    const markdownConfig: MarkdownConfig = {
      headingOffset: 1,
      headingIdPrefix: "page-",
      toc: { level: [3, 3] },
    }
    const result = compileMdxRouteModule({ source, markdownConfig, format: "mdx", id: "page.mdx" })
    expect(prepare).toHaveBeenCalledTimes(1)
    expect(compile).not.toHaveBeenCalled()
    expect(prepare.mock.calls[0][1]).not.toHaveProperty("headingOffset")
    expect(prepare.mock.calls[0][1]).not.toHaveProperty("headingIdPrefix")
    const metadata = readNativeMarkdownMetadata(source, "mdx", markdownConfig)
    expect(metadata.headings.map(({ id, level }) => ({ id, level }))).toStrictEqual([
      { id: "page-café", level: 3 },
      { id: "page-café-1", level: 3 },
    ])
    for (const heading of metadata.headings) {
      expect(result.code).toContain(JSON.stringify(heading.id))
    }
    expect(result.code).toContain('"id":"page-café-1"')
    expect(metadata.content).not.toMatch(/^# Café$/m)
  })

  it("reads changed YAML and heading IDs on every transform of the same file", () => {
    expect(compileWithTitle("Before")).toContain('"id":"before"')
    const changed = compileWithTitle("After")
    expect(changed).toContain('"title":"After"')
    expect(changed).toContain('"id":"after"')
    expect(changed).not.toContain('"before"')
  })
})

describe("Mermaid diagrams in the route module", () => {
  it("emits the diagram as JSX with colors that follow the page's color-scheme", async () => {
    const { code } = await compileMdxRouteModuleWithCode({
      format: "md",
      id: "diagram.md",
      markdownConfig: { mermaid: true },
      source: "# Flow\n\n```mermaid\nflowchart LR\n  A --> B\n```\n",
    })

    expect(code).toContain('<svg xmlns="http://www.w3.org/2000/svg" id="fm-mermaid-8"')
    expect(code).toContain("light-dark(")
    expect(code).not.toContain("_components.CodeBlock")
  })
})

const compileMdxPage = (source: string) =>
  compileMdxRouteModule({ format: "mdx", id: "page.mdx", markdownConfig: undefined, source }).code

describe("built-in MDX components in the route module", () => {
  it("imports only the built-ins the page references", () => {
    const code = compileMdxPage(
      `import { Local } from "./local"\n\n<Tabs><Tab>One</Tab></Tabs>\n\n> [!TIP]\n> Read this.\n\n<Local />\n\n<Custom.Thing />\n`
    )

    expect(code).toContain(
      'import { useArdoRouteMDXComponents as _ardoUseMDXComponents } from "ardo/mdx-provider";'
    )
    expect(code).not.toMatch(/import \{\s*useMDXComponents/u)
    expect(code).toContain(
      'import { ArdoTab as _ardoMdx_Tab, ArdoTabs as _ardoMdx_Tabs, ArdoTip as _ardoMdx_Tip } from "ardo/ui";'
    )
    expect(code).toContain(
      "const _ardoMdxBuiltIns = { Tab: _ardoMdx_Tab, Tabs: _ardoMdx_Tabs, Tip: _ardoMdx_Tip };"
    )
  })

  it("passes Ardo's image component only to a page with a Markdown image", () => {
    expect(compileMdxPage("# Shot\n\n![A screenshot](/shot.png)\n")).toContain(
      "const _ardoMdxBuiltIns = { Image: _ardoMdx_Image, img: _ardoMdx_Image };"
    )
  })

  it("imports no component for a page without built-ins", () => {
    const code = compileMdxPage("# Plain\n\nJust [a link](/guide).\n\n```ts\nconst a = 1\n```\n")

    expect(code.split("\n")[0]).toBe(
      'import { useArdoRouteMDXComponents as _provideComponents } from "ardo/mdx-provider";'
    )
    expect(code).not.toContain('from "ardo/ui"')
    expect(code).not.toContain("_ardoMdxBuiltIns")
    // Code fences render through CodeBlock, which comes with the Markdown elements.
    expect(code).toContain("_components.CodeBlock")
  })

  it("keeps the provider import on its own line, so the source map holds", () => {
    const lines = compileMdxPage("# Title\n\n<Badge>new</Badge>\n").split("\n")

    expect(lines[0]).toMatch(/^import \{ useArdoRouteMDXComponents /u)
    expect(lines[1]).toBe("function _createMdxContent(props) {")
  })
})
