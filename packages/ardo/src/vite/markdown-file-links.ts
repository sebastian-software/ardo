import type { DocumentReference } from "ferromark"
import path from "node:path"

import type { ContentRouteLookup } from "./content-sources"
import { isAbsoluteUrl } from "../shared/url"

/** A relative link naming a Markdown source file, with its query and fragment intact. */
export function findMarkdownFileLink<T>(
  destination: string,
  file: string,
  find: (candidate: string) => T | undefined
): { target: T | undefined; suffix: string } | undefined {
  if (destination.startsWith("/") || isAbsoluteUrl(destination)) return
  const match = /^(.*?)(\.mdx?)([?#].*)?$/u.exec(destination)
  if (match == null || /[?#]/u.test(match[1])) return
  let stem: string
  try {
    stem = decodeURIComponent(match[1])
  } catch {
    return { target: undefined, suffix: match[3] ?? "" }
  }
  if (/%(?:2f|5c)/iu.test(match[1])) {
    return { target: undefined, suffix: match[3] ?? "" }
  }
  const candidate = (extension: string) => path.resolve(path.dirname(file), stem + extension)
  const otherExtension = match[2] === ".md" ? ".mdx" : ".md"
  return {
    target: find(candidate(match[2])) ?? find(candidate(otherExtension)),
    suffix: match[3] ?? "",
  }
}

/** Try the published copies of a source file, preferring the current page's content mount. */
export function createMarkdownFileLookup<T>(
  routeFile: string,
  contentRoutes: ContentRouteLookup | undefined,
  lookup: (file: string) => T | undefined
) {
  return (candidate: string): T | undefined => {
    for (const file of contentRoutes?.routeFiles(candidate, routeFile) ?? []) {
      const target = lookup(file)
      if (target != null) return target
    }
    return lookup(candidate)
  }
}

/** Keep authored label formatting, including nested images and inline code. */
export function readMarkdownLinkLabel(source: string): string | undefined {
  if (!source.startsWith("[")) return undefined
  let depth = 0
  for (let index = 0; index < source.length; index++) {
    const character = source[index]
    if (character === "\\") index++
    else if (character === "`") index = inlineCodeEnd(source, index)
    else if (character === "[") depth++
    else if (character === "]" && --depth === 0) return source.slice(0, index + 1)
  }
  return undefined
}

function inlineCodeEnd(source: string, start: number): number {
  const opening = backtickRunEnd(source, start)
  const length = opening - start
  for (let index = opening; index < source.length; index++) {
    if (source[index] !== "`") continue
    const end = backtickRunEnd(source, index)
    if (end - index === length) return end - 1
    index = end - 1
  }
  return opening - 1
}

function backtickRunEnd(source: string, start: number): number {
  let end = start
  while (source[end] === "`") end++
  return end
}

export function escapeMarkdownLinkTitle(title: string): string {
  return title.replaceAll("\\", "\\\\").replaceAll('"', '\\"')
}

/** Change the destination alone for inline links, preserving their title and attributes. */
export function markdownLinkEdit(source: string, reference: DocumentReference, href: string) {
  const label = readMarkdownLinkLabel(source)
  if (label == null) return
  const start = label.length
  const target = `<${href.replaceAll("&", "&amp;").replaceAll("<", "%3C").replaceAll(">", "%3E")}>`
  if (source[start] === "(") {
    const beforeDestination = /^\(\s*/u.exec(source.slice(start))?.[0] ?? "("
    const offset = start + beforeDestination.length
    return { start: offset, end: inlineDestinationEnd(source, offset), replacement: target }
  }
  // Turn reference links into inline links, retaining any attributes after the reference label.
  const identifier = /^\[(?:\\.|[^\]\\])*\]/su.exec(source.slice(start))?.[0] ?? ""
  const title = reference.title == null ? "" : ` "${escapeMarkdownLinkTitle(reference.title)}"`
  return { start, end: start + identifier.length, replacement: `(${target}${title})` }
}

function inlineDestinationEnd(source: string, start: number): number {
  const wrapped = source[start] === "<"
  let depth = 0
  for (let index = start; index < source.length; index++) {
    const char = source[index]
    if (char === "\\") index++
    else if (wrapped) {
      if (char === ">") return index + 1
    } else if (char === "(") depth++
    else if ((char === ")" && depth-- === 0) || /\s/u.test(char)) return index
  }
  return source.length
}
