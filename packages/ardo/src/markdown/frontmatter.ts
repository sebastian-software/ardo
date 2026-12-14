import { prepareDocument } from "ferromark"
import { isMap, isScalar, LineCounter, parseDocument } from "yaml"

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

/** Source positions of authored top-level YAML keys, relative to the Markdown file. */
export function frontmatterFieldLocations(
  yaml: string
): Map<string, { line: number; column: number }> {
  const lineCounter = new LineCounter()
  const { contents } = parseDocument(yaml, { lineCounter })
  const locations = new Map<string, { line: number; column: number }>()
  if (!isMap(contents)) return locations
  for (const { key } of contents.items) {
    if (!isScalar(key) || key.range == null) continue
    const { line, col } = lineCounter.linePos(key.range[0])
    // The opening frontmatter fence is on the first line of the Markdown file.
    locations.set(String(key.value), { line: line + 1, column: col })
  }
  return locations
}
