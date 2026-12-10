import { prepareDocument } from "ferromark"

import { parseNativeFrontmatter } from "./native-metadata"

/** The frontmatter block at the top of a Markdown file, as Ferromark finds it for the build. */
export type MarkdownFrontmatterBlock = {
  /** Index in the source string where the body starts, after the closing fence line. */
  bodyStart: number
  kind: "toml" | "yaml" | undefined
  /** The text between the fences. */
  source: string
}

/**
 * Find the frontmatter block with the same native parser the build uses, so every reader agrees
 * on what counts as frontmatter: a UTF-8 byte order mark, CRLF line endings, and spaces or tabs
 * after a fence are accepted. Returns undefined when the file has no frontmatter block.
 */
export function findMarkdownFrontmatter(source: string): MarkdownFrontmatterBlock | undefined {
  const { metadata } = prepareDocument(source, { format: "md", frontMatter: true })
  if (metadata.frontMatter == null || metadata.frontMatterSpan == null) return undefined

  // The span counts UTF-8 bytes; the caller indexes the JavaScript string.
  const head = Buffer.from(source, "utf8").subarray(0, metadata.frontMatterSpan.end)
  return {
    bodyStart: head.toString("utf8").length,
    kind: metadata.frontMatterKind,
    source: metadata.frontMatter,
  }
}

/**
 * Read a Markdown file's frontmatter fields the way the build does. A file without frontmatter
 * has no fields. Throws for TOML frontmatter, invalid YAML, or YAML that is not a mapping.
 */
export function readMarkdownFrontmatter(source: string): {
  bodyStart: number
  data: Record<string, unknown>
} {
  const block = findMarkdownFrontmatter(source)
  return {
    bodyStart: block?.bodyStart ?? 0,
    data: parseNativeFrontmatter(block?.source, block?.kind),
  }
}
