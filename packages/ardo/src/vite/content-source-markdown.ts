import { compileJsx } from "ferromark"
import path from "node:path"
import { stringify } from "yaml"

import type {
  ContentSourceFile,
  ContentSourceFrontmatterValue,
  ContentSourceMapping,
} from "./content-sources"

import { parseNativeFrontmatter } from "../markdown/native-metadata"
import { formatTitleFromName } from "../shared/title-case"

/** The route file Ardo writes for one content-source file: its frontmatter and body. */
export function createMaterializedMarkdown(input: {
  file: ContentSourceFile
  source: Pick<ContentSourceMapping, "frontmatter">
}): string {
  const parsed = compileJsx(input.file.content, {
    format: input.file.filePath.endsWith(".mdx") ? "mdx" : "md",
    frontMatter: true,
  })
  const data = parseNativeFrontmatter(parsed.frontMatter, parsed.frontMatterKind)
  const content = removeFrontmatter(input.file.content, parsed.frontMatterSpan)
  const frontmatter = {
    editLink: false,
    lastUpdated: false,
    ...(parsed.frontMatterSpan == null
      ? createDefaultFrontmatter(
          input.file,
          parsed.headings.find((heading) => heading.level === 1)?.text
        )
      : data),
    ...input.source.frontmatter?.(input.file),
  }

  if (Object.keys(frontmatter).length === 0) {
    return `${content.trimStart()}\n`
  }

  return `${serializeFrontmatter(frontmatter)}${content.trimStart()}`
}

function removeFrontmatter(
  source: string,
  range: { start: number; end: number } | undefined
): string {
  if (range == null) return source
  const bytes = Buffer.from(source)
  return Buffer.concat([bytes.subarray(0, range.start), bytes.subarray(range.end)]).toString()
}

function createDefaultFrontmatter(
  file: ContentSourceFile,
  heading: string | undefined
): Record<string, ContentSourceFrontmatterValue> {
  return {
    title: heading ?? formatTitleFromFileName(file.relativePath),
    order: findFilenameOrder(file.relativePath),
  }
}

function findFilenameOrder(relativePath: string): number | undefined {
  const match = /^\d+/u.exec(path.basename(relativePath))
  return match == null ? undefined : Number(match[0])
}

function formatTitleFromFileName(relativePath: string): string {
  const baseName = path.basename(relativePath).replace(/\.(?:md|mdx)$/u, "")
  return formatTitleFromName(baseName.replace(/^\d+[-_. ]*/u, ""))
}

function serializeFrontmatter(frontmatter: Record<string, ContentSourceFrontmatterValue>): string {
  // Double-quoted strings and no line folding keep earlier outputs for scalar fields unchanged.
  const yaml = stringify(frontmatter, {
    defaultKeyType: "PLAIN",
    defaultStringType: "QUOTE_DOUBLE",
    lineWidth: 0,
  })
  return `---\n${yaml}---\n\n`
}
