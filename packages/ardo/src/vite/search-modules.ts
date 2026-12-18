import type { SearchDoc } from "./search-index"

import {
  joinSearchHeadings,
  type SearchHeadingRecord,
  type SearchHeadingsPage,
  type SearchTextRecord,
  type SearchTextShard,
} from "../shared/search-text"

export const VIRTUAL_SEARCH_HEADINGS_ID = "virtual:ardo/search-headings"
export const VIRTUAL_SEARCH_TEXT_ID = "virtual:ardo/search-text"

/**
 * Text per shard, in UTF-16 code units. A site with 1,000 typical pages gets about 20 shards of
 * about 60 KB gzip each, which download in parallel after the headings.
 */
const SEARCH_TEXT_SHARD_LENGTH = 256 * 1024

/** A locale's records in the browser: every locale's records without i18n. */
export function filterSearchLocale(docs: SearchDoc[], locale: string | undefined): SearchDoc[] {
  return locale == null ? docs : docs.filter((doc) => doc.localeId === locale)
}

/** The module ID of a locale's headings, or of one of its text shards. */
export function searchModuleId(base: string, locale: string, shard?: number): string {
  const query = [
    ...(locale === "" ? [] : [`locale=${encodeURIComponent(locale)}`]),
    ...(shard == null ? [] : [`shard=${shard}`]),
  ]
  return query.length === 0 ? base : `${base}?${query.join("&")}`
}

/** Read `locale` and `shard` from a module ID created by searchModuleId(). */
export function readSearchModuleQuery(id: string): { locale?: string; shard?: number } {
  const queryStart = id.indexOf("?")
  if (queryStart === -1) return {}
  const query = new URLSearchParams(id.slice(queryStart + 1))
  const locale = query.get("locale")
  const shard = query.get("shard")
  return {
    ...(locale == null ? {} : { locale }),
    ...(shard == null || !/^\d+$/u.test(shard) ? {} : { shard: Number(shard) }),
  }
}

/**
 * The first search's module: every page's titles and headings, and loaders for the text shards.
 * Repeated page fields are written once per page, so the module stays small on large sites.
 */
export function searchHeadingsModule(docs: SearchDoc[], locale: string): string {
  const loaders = planSearchTextShards(docs).map(
    (_start, shard) =>
      `() => import(${JSON.stringify(searchModuleId(VIRTUAL_SEARCH_TEXT_ID, locale, shard))})`
  )
  return `export const pages = ${JSON.stringify(encodeSearchHeadings(docs))};
export const text = [${loaders.join(",")}];`
}

/** One text shard: the rest of each record's `content` after its headings, and its excerpt. */
export function searchTextModule(docs: SearchDoc[], shard: number): string | undefined {
  const starts = planSearchTextShards(docs)
  const start = starts[shard]
  if (start == null) return undefined
  const records = docs
    .slice(start, starts[shard + 1] ?? docs.length)
    .map((doc) => encodeSearchText(doc))
  const value: SearchTextShard = [start, records]
  return `export default ${JSON.stringify(value)};`
}

/** The index of each shard's first record. Shards end at the record that crosses the limit. */
function planSearchTextShards(docs: SearchDoc[]): number[] {
  const starts: number[] = []
  let length = SEARCH_TEXT_SHARD_LENGTH
  for (const [index, doc] of docs.entries()) {
    if (length >= SEARCH_TEXT_SHARD_LENGTH) {
      starts.push(index)
      length = 0
    }
    const [text, excerpt] = encodeSearchText(doc)
    length += text.length + (typeof excerpt === "string" ? excerpt.length : 0)
  }
  return starts
}

export function encodeSearchHeadings(docs: SearchDoc[]): SearchHeadingsPage[] {
  const pages: SearchHeadingsPage[] = []
  let page: SearchHeadingsPage | undefined
  let previous: string[] = []
  for (const doc of docs) {
    const pagePath = getPagePath(doc)
    if (page?.[0] !== pagePath || page[1] !== doc.pageTitle || page[2] !== (doc.section ?? 0)) {
      page = [pagePath, doc.pageTitle, doc.section ?? 0]
      pages.push(page)
      previous = []
    }
    const record: SearchHeadingRecord = [
      doc.anchor ?? 0,
      doc.title === doc.pageTitle ? 0 : doc.title,
      encodeHierarchy(doc, previous),
    ]
    if (doc.table === true) record.push(1)
    page.push(record)
    previous = doc.headingHierarchy
  }
  return pages
}

function getPagePath(doc: SearchDoc): string {
  const hash = doc.path.indexOf("#")
  return hash === -1 ? doc.path : doc.path.slice(0, hash)
}

function encodeHierarchy(doc: SearchDoc, previous: readonly string[]): number | string[] {
  const hierarchy = doc.headingHierarchy
  if (hierarchy.length === 1 && hierarchy[0] === doc.pageTitle) return 0
  const depth = hierarchy.length
  const followsPrevious =
    depth > 0 &&
    hierarchy[depth - 1] === doc.title &&
    previous.length >= depth - 1 &&
    hierarchy.slice(0, -1).every((heading, index) => previous[index] === heading)
  return followsPrevious ? depth : hierarchy
}

function encodeSearchText(doc: SearchDoc): SearchTextRecord {
  const headings = joinSearchHeadings(doc.title, doc.pageTitle, doc.headingHierarchy)
  const excerpt = packExcerpt(doc.content, doc.excerpt)
  // createSearchRecords() starts `content` with the headings, so a shard carries only the rest.
  return doc.content.startsWith(headings)
    ? [doc.content.slice(headings.length), excerpt]
    : [doc.content, excerpt, 1]
}

/** The excerpt usually occurs verbatim in the indexed text. Use UTF-16 offsets for slice. */
export function packExcerpt(content: string, excerpt: string): string | [number, number] {
  if (excerpt.length < 12) return excerpt
  const start = content.indexOf(excerpt)
  return start === -1 ? excerpt : [start, start + excerpt.length]
}
