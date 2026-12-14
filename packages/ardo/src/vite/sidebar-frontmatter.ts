import { readFileSync, statSync } from "node:fs"
import fs from "node:fs/promises"

import type { MarkdownConfig } from "../config/types"
import type { PageFrontmatterMetadata } from "./page-metadata"

import { readNativeMarkdownFrontmatter } from "../markdown/native-metadata"
import { parsePageFrontmatterMetadata, toFrontmatterRecord } from "./page-metadata"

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
  value: null | SidebarFrontmatter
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
    return await readCachedFrontmatter(filePath, markdown)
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
    return (await readCachedFrontmatter(filePath, markdown)) ?? {}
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
): boolean {
  const previous = cachedFrontmatter.get(filePath)
  cachedFrontmatter.delete(filePath)
  let next: null | SidebarFrontmatter
  try {
    const stat = statSync(filePath)
    const content = readFileSync(filePath, "utf8")
    next = parseSidebarFrontmatter(filePath, content, markdown)
    cachedFrontmatter.set(filePath, {
      markdown,
      mtimeMs: stat.mtimeMs,
      size: stat.size,
      value: next,
    })
  } catch {
    return true
  }
  if (previous == null || previous.markdown !== markdown) return true
  return !isSameSidebarFrontmatter(previous.value, next)
}

async function readCachedFrontmatter(
  filePath: string,
  markdown: MarkdownConfig | undefined
): Promise<null | SidebarFrontmatter> {
  let stat
  try {
    stat = await fs.stat(filePath)
  } catch (error) {
    cachedFrontmatter.delete(filePath)
    throw error
  }
  const cached = cachedFrontmatter.get(filePath)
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
  cachedFrontmatter.set(filePath, { markdown, mtimeMs: stat.mtimeMs, size: stat.size, value })
  return value
}

function parseSidebarFrontmatter(
  filePath: string,
  fileContent: string,
  markdown: MarkdownConfig = {}
): null | SidebarFrontmatter {
  try {
    const metadata = parsePageFrontmatterMetadata(
      toFrontmatterRecord(
        readNativeMarkdownFrontmatter(
          fileContent,
          filePath.endsWith(".mdx") ? "mdx" : "md",
          markdown
        )
      )
    )
    return pickSidebarFields(metadata)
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

function isSameSidebarFrontmatter(
  left: null | SidebarFrontmatter,
  right: null | SidebarFrontmatter
): boolean {
  if (left == null || right == null) return left === right
  return (
    left._ardoApi?.category === right._ardoApi?.category &&
    left.collapsed === right.collapsed &&
    left.order === right.order &&
    isSameSidebarOption(left.sidebar, right.sidebar) &&
    left.title === right.title
  )
}

function isSameSidebarOption(
  left: SidebarFrontmatter["sidebar"],
  right: SidebarFrontmatter["sidebar"]
): boolean {
  return (
    left === right ||
    (typeof left === "object" &&
      typeof right === "object" &&
      left.label === right.label &&
      left.badge === right.badge)
  )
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
