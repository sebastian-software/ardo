import path from "node:path"

import { toPosixSegments } from "./llms-pages"
import type { LlmsRouteEntry, LlmsScope, OrderedPage } from "./llms-text"

/** One line of `llms.txt`; a generated reference index counts the pages it stands for. */
export type LlmsLink = OrderedPage & { referencePages?: number }

/** Matches only generated reference pages with an identical default-language counterpart. */
export function sharedReferenceLookup(root: LlmsScope, directories: readonly string[] = []) {
  const referenceDirs = directories.map((dir) => referenceDirSegments(dir)).filter(Boolean)
  const isReference = referenceRouteLookup(referenceDirs)
  const referenceContent = (entry: LlmsRouteEntry, localeId: string | undefined) => {
    if (localeId == null) return entry.content
    // Generators include their locale folder in local link targets. Ignore that folder when
    // comparing corresponding pages, and keep the original link destinations in every export.
    return entry.content.replaceAll(/\]\(\/([^/\s)]+)\/([^\s)]+)/gu, (link, locale, target) => {
      const pathname = target.split(/[?#]/u, 1)[0]
      return locale === localeId &&
        referenceDirs.some(
          (dir) => dir === `${locale}/${pathname}` || `${locale}/${pathname}`.startsWith(`${dir}/`)
        )
        ? `](/${target}`
        : link
    })
  }
  const defaultReferences = new Map(
    root.pages
      .filter(({ entry }) => isReference(entry))
      .map(({ entry }) => [
        entry.routePath,
        {
          body: referenceContent(entry, root.localeId),
          title: entry.metadata.title,
          description: entry.metadata.description,
        },
      ])
  )

  return (entry: LlmsRouteEntry, localeId: string) => {
    const original = isReference(entry) && defaultReferences.get(entry.routePath)
    return (
      original &&
      original.title === entry.metadata.title &&
      original.description === entry.metadata.description &&
      original.body === referenceContent(entry, localeId)
    )
  }
}

export function referenceRouteLookup(referenceDirs: readonly string[] = []) {
  const dirs = referenceDirs.map((dir) => referenceDirSegments(dir)).filter((dir) => dir !== "")
  return (entry: Pick<LlmsRouteEntry, "metadata">) => {
    const sourcePath = toPosixSegments(entry.metadata.sourcePath)
    const dir = dirs.find((candidate) => sourcePath.startsWith(`${candidate}/`))
    return dir == null ? undefined : { dir, file: sourcePath.slice(dir.length + 1) }
  }
}

/** A configured output folder as route source paths spell it: `tmp/../api/` is `api`. */
function referenceDirSegments(dir: string): string {
  return toPosixSegments(path.posix.normalize(dir.replaceAll("\\", "/")))
}

/** Replaces the pages of each generated reference folder with a link to its index. */
export function collapseReferences(
  docs: OrderedPage[],
  referenceDirs?: readonly string[]
): LlmsLink[] {
  const referenceDir = referenceRouteLookup(referenceDirs)
  const indexes = new Map<string, LlmsLink>()
  for (const doc of docs) {
    const reference = referenceDir(doc.entry)
    if (reference != null && /^index\.mdx?$/u.test(reference.file))
      indexes.set(reference.dir, { ...doc, referencePages: 0 })
  }

  const links: LlmsLink[] = []
  for (const doc of docs) {
    const reference = referenceDir(doc.entry)
    const index = reference == null ? undefined : indexes.get(reference.dir)
    if (index == null) links.push(doc)
    else if (index.entry === doc.entry) links.push(index)
    else index.referencePages = (index.referencePages ?? 0) + 1
  }
  return links
}
