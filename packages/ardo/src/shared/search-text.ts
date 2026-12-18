/**
 * The split search payload (#887). The first search loads every page's titles and headings,
 * grouped by page. The body text and excerpts follow in text shards, which complete each record.
 */

/**
 * One page: its path without an anchor, its title, its section label (0 when it has none), and
 * its records in index order.
 */
export type SearchHeadingsPage = [
  pagePath: string,
  pageTitle: string,
  section: string | 0,
  ...records: SearchHeadingRecord[],
]

/**
 * One record: its anchor (0 for the page's introduction), its title (0 when it is the page
 * title), its heading hierarchy, and 1 when a table leads the section. The hierarchy is 0 for
 * `[pageTitle]`, a depth that keeps that many headings of the previous record's hierarchy with
 * this record's title last, or the full list when neither describes it.
 */
export type SearchHeadingRecord =
  | [anchor: string | 0, title: string | 0, hierarchy: number | string[]]
  | [anchor: string | 0, title: string | 0, hierarchy: number | string[], table: 1]

/**
 * The text that completes one record: what follows its heading text in `content`, and its
 * excerpt, either verbatim or as UTF-16 offsets into the completed `content`. A third element, 1,
 * marks a record whose text is its whole `content`.
 */
export type SearchTextRecord =
  [rest: string, excerpt: SearchExcerpt] | [content: string, excerpt: SearchExcerpt, whole: 1]

export type SearchExcerpt = string | [start: number, end: number]

/** A text shard: the index of its first record, and the text of consecutive records. */
export type SearchTextShard = [start: number, records: SearchTextRecord[]]

/** Join text parts into one string with collapsed whitespace, skipping empty and repeated parts. */
export function joinSearchText(parts: readonly string[]): string {
  const seen = new Set<string>()
  const uniqueParts: string[] = []
  for (const part of parts) {
    const normalizedPart = collapseWhitespace(part)
    if (normalizedPart === "" || seen.has(normalizedPart)) continue
    seen.add(normalizedPart)
    uniqueParts.push(normalizedPart)
  }
  return uniqueParts.join(" ")
}

/** The start of every record's `content`: its title, page title, and heading hierarchy. */
export function joinSearchHeadings(
  title: string,
  pageTitle: string,
  headingHierarchy: readonly string[]
): string {
  return joinSearchText([title, pageTitle, ...headingHierarchy])
}

export function collapseWhitespace(content: string): string {
  let result = ""
  let previousWasSpace = false

  for (const character of content) {
    const isSpace =
      character === " " || character === "\n" || character === "\t" || character === "\r"
    if (isSpace) {
      if (!previousWasSpace) {
        result += " "
      }
      previousWasSpace = true
      continue
    }

    result += character
    previousWasSpace = false
  }

  return result.trim()
}
