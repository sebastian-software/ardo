import fs from "node:fs/promises"
import path from "node:path"

import type {
  CollectionDefinition,
  CollectionEntry,
  CollectionsConfig,
} from "../config/collections"
import type { ContentSourceMapping } from "./content-sources"

import { readNativeMarkdownFrontmatter } from "../markdown/native-metadata"
import { isMarkdownFile } from "../shared/url"

export function createCollectionContentSources(
  collections: CollectionsConfig | undefined
): ContentSourceMapping[] {
  if (collections == null) return []
  return Object.values(collections).map(({ from, to }) => ({ from, to }))
}

export async function readCollections(input: {
  collections: CollectionsConfig | undefined
  root: string
}): Promise<Record<string, Array<CollectionEntry<unknown>>>> {
  const result: Record<string, Array<CollectionEntry<unknown>>> = {}
  for (const [name, definition] of Object.entries(input.collections ?? {})) {
    const entries = await readCollection(path.resolve(input.root, definition.from), definition)
    result[name] = entries.map((entry) => ({
      ...entry,
      sourcePath: path.relative(input.root, entry.sourcePath).replaceAll("\\", "/"),
    }))
  }
  return result
}

async function readCollection(
  sourcePath: string,
  definition: CollectionDefinition<unknown>
): Promise<Array<CollectionEntry<unknown>>> {
  const stat = await fs.stat(sourcePath)
  const files = stat.isDirectory() ? await readMarkdownFiles(sourcePath) : [sourcePath]
  const entries: Array<CollectionEntry<unknown>> = []

  for (const filePath of files) {
    if (!isMarkdownFile(filePath)) continue
    const data = readNativeMarkdownFrontmatter(
      await fs.readFile(filePath, "utf8"),
      filePath.endsWith(".mdx") ? "mdx" : "md"
    )
    try {
      entries.push({
        data: definition.schema == null ? data : definition.schema(data),
        sourcePath: filePath,
      })
    } catch (error) {
      throw new Error(
        `[ardo] Failed to validate collection entry ${filePath}: ${formatUnknownError(error)}`,
        { cause: error }
      )
    }
  }

  return entries
}

async function readMarkdownFiles(directory: string): Promise<string[]> {
  const entries = await fs.readdir(directory, { withFileTypes: true })
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const entryPath = path.join(directory, entry.name)
      return entry.isDirectory() ? readMarkdownFiles(entryPath) : [entryPath]
    })
  )
  return nested.flat().sort()
}

function formatUnknownError(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
