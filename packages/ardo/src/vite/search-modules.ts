import { createHash } from "node:crypto"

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

/** Which locale, shard, and (in development) headings generation a search module ID names. */
export type SearchModuleQuery = { locale?: string; shard?: number; generation?: string }

/** The module ID of a locale's headings, or of one of its text shards. */
export function searchModuleId(base: string, { locale, shard, generation }: SearchModuleQuery) {
  const query = [
    ...(locale == null || locale === "" ? [] : [`locale=${encodeURIComponent(locale)}`]),
    ...(shard == null ? [] : [`shard=${shard}`]),
    ...(generation == null ? [] : [`generation=${generation}`]),
  ]
  return query.length === 0 ? base : `${base}?${query.join("&")}`
}

/** Read the query of a module ID created by searchModuleId(). */
export function readSearchModuleQuery(id: string): SearchModuleQuery {
  const queryStart = id.indexOf("?")
  if (queryStart === -1) return {}
  const query = new URLSearchParams(id.slice(queryStart + 1))
  const locale = query.get("locale")
  const shard = query.get("shard")
  const generation = query.get("generation")
  return {
    ...(locale == null ? {} : { locale }),
    ...(shard == null || !/^\d+$/u.test(shard) ? {} : { shard: Number(shard) }),
    ...(generation == null ? {} : { generation }),
  }
}

/** A locale's split search, encoded once per route scan and shared by all of its modules. */
export type SearchPlan = {
  locale: string
  pages: SearchHeadingsPage[]
  text: SearchTextRecord[]
  /** The index of each shard's first record. */
  starts: number[]
  /** Identifies the headings and shard boundaries, and so where every record is. */
  generation: string
}

const plans = new WeakMap<SearchDoc[], Map<string, SearchPlan>>()

/** The plan for `locale` in one scan's records, computed on first use. */
export function planSearch(docs: SearchDoc[], locale: string | undefined): SearchPlan {
  let byLocale = plans.get(docs)
  if (byLocale == null) {
    byLocale = new Map()
    plans.set(docs, byLocale)
  }
  const key = locale ?? ""
  let plan = byLocale.get(key)
  if (plan == null) {
    plan = createSearchPlan(filterSearchLocale(docs, locale), key)
    byLocale.set(key, plan)
  }
  return plan
}

function createSearchPlan(docs: SearchDoc[], locale: string): SearchPlan {
  const pages = encodeSearchHeadings(docs)
  const text = docs.map((doc) => encodeSearchText(doc))
  const starts = planShards(text)
  // Records are placed by position, and the headings module lists the shards by number.
  const generation = createHash("sha256")
    .update(JSON.stringify([pages, starts]))
    .digest("base64url")
    .slice(0, 12)
  return { locale, pages, text, starts, generation }
}

/**
 * The first search's module: every page's titles and headings, and loaders for the text shards.
 * Repeated page fields are written once per page, so the module stays small on large sites. In
 * development, the shard IDs name the headings' generation, so an edit between the two requests
 * cannot pair these headings with text from different records.
 */
export function searchHeadingsModule(plan: SearchPlan, { pinned }: { pinned: boolean }): string {
  const loaders = plan.starts.map((_start, shard) => {
    const id = searchModuleId(VIRTUAL_SEARCH_TEXT_ID, {
      locale: plan.locale,
      shard,
      ...(pinned ? { generation: plan.generation } : {}),
    })
    return `() => import(${JSON.stringify(id)})`
  })
  return `export const pages = ${JSON.stringify(plan.pages)};
export const text = [${loaders.join(",")}];`
}

/** One text shard: the rest of each record's `content` after its headings, and its excerpt. */
export function searchTextModule(plan: SearchPlan, shard: number): string | undefined {
  const start = plan.starts[shard]
  if (start == null) return undefined
  const value: SearchTextShard = [start, plan.text.slice(start, plan.starts[shard + 1])]
  return `export default ${JSON.stringify(value)};`
}

/** The index of each shard's first record. Shards end at the record that crosses the limit. */
function planShards(text: SearchTextRecord[]): number[] {
  const starts: number[] = []
  let length = SEARCH_TEXT_SHARD_LENGTH
  for (const [index, [rest, excerpt]] of text.entries()) {
    if (length >= SEARCH_TEXT_SHARD_LENGTH) {
      starts.push(index)
      length = 0
    }
    length += rest.length + (typeof excerpt === "string" ? excerpt.length : 0)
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
