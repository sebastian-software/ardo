import type { ThemeInput } from "@ferriki/core"
import type { CompileJsxOptions } from "ferromark"

// =============================================================================
// Markdown Config
// =============================================================================

type NativeMarkdownConfig = Pick<
  CompileJsxOptions,
  | "allowLinkRefs"
  | "autolinkLiterals"
  | "blockquoteAttributions"
  | "bracketedSpans"
  | "callouts"
  | "cjkEmphasis"
  | "definitionLists"
  | "extendedAttributes"
  | "footnotes"
  | "guillemetDigraphs"
  | "headingAttributes"
  | "headingIdPrefix"
  | "headingOffset"
  | "highlight"
  | "imageAttributes"
  | "imageCaptions"
  | "inlineFootnotes"
  | "insertions"
  | "lineComments"
  | "math"
  | "mergedTableCells"
  | "passes"
  | "strikethrough"
  | "subscript"
  | "superscript"
  | "tableAttributes"
  | "tables"
  | "taskLists"
  | "typography"
>

export type MarkdownConfig = {
  /** Ferriki syntax-highlighting theme name or light/dark theme pair. */
  theme?: { light: ThemeInput; dark: ThemeInput } | ThemeInput
  /** Show line numbers in code blocks */
  lineNumbers?: boolean
  /**
   * Render `mermaid` fences as static SVG with the optional `@ferrigura/core`
   * package. `config` is passed to Ferrigura's renderer. Default: off.
   */
  mermaid?: boolean | { config?: Readonly<Record<string, unknown>> }
  /**
   * Generate heading IDs and section links for Markdown and MDX. Default: `true`.
   *
   * Heading ids drive the page outline, `#fragment` deep links, and search
   * results that point to a section. With `false`, headings get no `id`, the
   * section links are hidden, the outline is empty, and search results
   * only point to the page.
   */
  anchor?: boolean
  /** Table of contents configuration */
  toc?: {
    level?: [number, number]
  }
} & NativeMarkdownConfig
