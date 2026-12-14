import { SEARCH_WORD } from "./search-index"

export type SearchMatch = {
  id: string
  title: string
  path: string
  pagePath: string
  pageTitle: string
  excerpt?: string
  section?: string
  /** Indexed words that satisfied the query, including synonyms and spelling corrections. */
  terms: ReadonlySet<string>
}

/** Group ranked hits by page, keeping the best hit's rank and putting a page hit first. */
export function groupSearchMatches(rawResults: Array<Record<string, unknown>>): SearchMatch[] {
  const pages = new Map<string, SearchMatch[]>()
  for (const result of rawResults) {
    const { path, title, pageTitle, excerpt, section, terms } = result
    if (typeof path !== "string" || typeof title !== "string") continue
    const hash = path.indexOf("#")
    const pagePath = hash === -1 ? path : path.slice(0, hash)
    const match: SearchMatch = {
      id: String(result.id),
      title,
      path,
      pagePath,
      pageTitle: typeof pageTitle === "string" ? pageTitle : title,
      excerpt: typeof excerpt === "string" ? excerpt : undefined,
      section: typeof section === "string" ? section : undefined,
      terms: new Set<string>(Array.isArray(terms) ? terms : []),
    }
    let page = pages.get(pagePath)
    if (page == null) {
      page = []
      pages.set(pagePath, page)
    }
    if (hash === -1) page.unshift(match)
    else page.push(match)
  }
  return [...pages.values()].flat()
}

const EXCERPT_LENGTH = 160
const EXCERPT_LEAD_IN = 40

export type SearchTextPart = { text: string; highlighted?: true; start: number }

/** Split text at matched words; excerpts give the first match room near the start. */
export function getSearchTextParts(
  text: string,
  terms: ReadonlySet<string>,
  excerpt = false
): SearchTextPart[] {
  const hits = [...text.matchAll(SEARCH_WORD)].filter(([word]) => terms.has(word.toLowerCase()))
  const { start, end } = excerptBounds(text, hits[0]?.index ?? 0, excerpt)
  const parts: SearchTextPart[] = []
  let cursor = start
  for (const hit of hits) {
    const offset = hit.index
    if (offset >= end) break
    if (offset < start) continue
    if (offset > cursor) parts.push({ text: text.slice(cursor, offset), start: cursor })
    cursor = Math.min(end, offset + hit[0].length)
    parts.push({ text: text.slice(offset, cursor), start: offset, highlighted: true })
  }
  if (cursor < end) parts.push({ text: text.slice(cursor, end), start: cursor })
  if (start > 0) parts.unshift({ text: "…", start: -1 })
  if (end < text.length) parts.push({ text: "…", start: end })
  return parts
}

function excerptBounds(text: string, firstHit: number, excerpt: boolean) {
  let start = 0
  if (excerpt && firstHit > EXCERPT_LEAD_IN) {
    // Start on a word boundary near the match, staying at or before the matched word.
    const near = text.indexOf(" ", firstHit - EXCERPT_LEAD_IN)
    start = near !== -1 && near < firstHit ? near + 1 : firstHit
  }
  let end = text.length
  if (excerpt && end - start > EXCERPT_LENGTH) {
    const max = start + EXCERPT_LENGTH
    const boundary = text.lastIndexOf(" ", max)
    end = boundary > firstHit ? boundary : max
  }

  return { start, end }
}
