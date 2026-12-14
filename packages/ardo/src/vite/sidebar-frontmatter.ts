import { readFileSync, statSync } from "node:fs"
import fs from "node:fs/promises"
import { isDeepStrictEqual } from "node:util"

import type { MarkdownConfig } from "../config/types"
import type { PageFrontmatterMetadata } from "./page-metadata"

import { readNativeMarkdownFrontmatter } from "../markdown/native-metadata"
import { parsePageFrontmatterMetadata, toFrontmatterRecord } from "./page-metadata"
import { normalizePath } from "./path-utils"

/** The frontmatter fields the generated sidebars read. */
export type SidebarFrontmatter = Pick<
  PageFrontmatterMetadata,
  "_ardoApi" | "collapsed" | "order" | "sidebar" | "title"
>

type CachedSidebarFrontmatter = {
  markdown: MarkdownConfig | undefined
  mtimeMs: number
  size: number
  /** `null` when the frontmatter does not parse. */
  value: null | { frontmatter: Record<string, unknown>; sidebar: SidebarFrontmatter }
}

/**
 * Sidebar fields by file, so regenerating the sidebars in dev re-reads only files whose size or
 * modification time changed. Dev invalidation compares against it to tell a sidebar-relevant
 * edit from a body-only one.
 */
const cachedFrontmatter = new Map<string, CachedSidebarFrontmatter>()

/** An unreadable page, such as a dangling link or one removed mid-scan, only loses its own entry. */
export async function readSidebarPageFrontmatter(
  filePath: string,
  markdown: MarkdownConfig | undefined
): Promise<null | SidebarFrontmatter> {
  try {
    const value = await readCachedFrontmatter(filePath, markdown)
    return value?.sidebar ?? null
  } catch (error) {
    warnFrontmatterReadFailure(filePath, error)
    return null
  }
}

/** A folder's index page; `null` when it does not exist. */
export async function readSidebarIndexFrontmatter(
  filePath: string,
  markdown: MarkdownConfig | undefined
): Promise<null | SidebarFrontmatter> {
  try {
    // An existing index still identifies the directory route when its metadata
    // is malformed; only the metadata falls back, and child pages remain visible.
    const value = await readCachedFrontmatter(filePath, markdown)
    return value?.sidebar ?? {}
  } catch (error) {
    if (!isFileNotFoundError(error)) {
      warnFrontmatterReadFailure(filePath, error)
    }
    return null
  }
}

/**
 * Re-read one changed file and report whether its sidebar fields differ from what the sidebars
 * were last generated from. A file the cache has not seen counts as changed. It reads
 * synchronously, so the watcher can invalidate and reload in the same tick as before.
 */
export function refreshSidebarFrontmatter(
  filePath: string,
  markdown: MarkdownConfig | undefined
): { metadata: boolean; sidebar: boolean } {
  const cacheKey = normalizePath(filePath)
  const previous = cachedFrontmatter.get(cacheKey)
  cachedFrontmatter.delete(cacheKey)
  let next: CachedSidebarFrontmatter["value"]
  try {
    const stat = statSync(filePath)
    const content = readFileSync(filePath, "utf8")
    next = parseSidebarFrontmatter(filePath, content, markdown)
    cachedFrontmatter.set(cacheKey, {
      markdown,
      mtimeMs: stat.mtimeMs,
      size: stat.size,
      value: next,
    })
  } catch {
    return { metadata: true, sidebar: true }
  }
  if (previous == null || previous.markdown !== markdown) return { metadata: true, sidebar: true }
  return {
    metadata: !isDeepStrictEqual(previous.value?.frontmatter, next?.frontmatter),
    sidebar: !isDeepStrictEqual(previous.value?.sidebar, next?.sidebar),
  }
}

async function readCachedFrontmatter(
  filePath: string,
  markdown: MarkdownConfig | undefined
): Promise<CachedSidebarFrontmatter["value"]> {
  const cacheKey = normalizePath(filePath)
  let stat
  try {
    stat = await fs.stat(filePath)
  } catch (error) {
    cachedFrontmatter.delete(cacheKey)
    throw error
  }
  const cached = cachedFrontmatter.get(cacheKey)
  if (
    cached != null &&
    cached.markdown === markdown &&
    cached.mtimeMs === stat.mtimeMs &&
    cached.size === stat.size
  ) {
    return cached.value
  }
  const content = await fs.readFile(filePath, "utf8")
  const value = parseSidebarFrontmatter(filePath, content, markdown)
  cachedFrontmatter.set(cacheKey, { markdown, mtimeMs: stat.mtimeMs, size: stat.size, value })
  return value
}

function parseSidebarFrontmatter(
  filePath: string,
  fileContent: string,
  markdown: MarkdownConfig = {}
): CachedSidebarFrontmatter["value"] {
  try {
    const frontmatter = readNativeMarkdownFrontmatter(
      fileContent,
      filePath.endsWith(".mdx") ? "mdx" : "md",
      markdown
    )
    const metadata = parsePageFrontmatterMetadata(toFrontmatterRecord(frontmatter))
    return { frontmatter, sidebar: pickSidebarFields(metadata) }
  } catch (error) {
    warnFrontmatterReadFailure(filePath, error)
    return null
  }
}

function pickSidebarFields(metadata: PageFrontmatterMetadata): SidebarFrontmatter {
  const { _ardoApi, collapsed, order, sidebar, title } = metadata
  return {
    ...(_ardoApi == null ? {} : { _ardoApi }),
    ...(collapsed == null ? {} : { collapsed }),
    ...(order == null ? {} : { order }),
    ...(sidebar == null ? {} : { sidebar }),
    ...(title == null ? {} : { title }),
  }
}

function warnFrontmatterReadFailure(filePath: string, error: unknown): void {
  console.warn(`[ardo] Skipping sidebar metadata for ${filePath}: ${formatErrorMessage(error)}`)
}

function formatErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export function isFileNotFoundError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "ENOENT"
  )
}
