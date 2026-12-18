import type MiniSearch from "minisearch"
import type { Options, SearchOptions, SearchResult } from "minisearch"

import type * as SearchBuilder from "./build-search-index"

import type { SearchHeadingsPage, SearchTextShard } from "../../shared/search-text"

export type SearchDoc = {
  id: string
  title: string
  pageTitle: string
  content: string
  excerpt: string
  path: string
  section?: string
  table?: true
}

/** Typo tolerance as a share of the term length. */
const SEARCH_FUZZINESS = 0.2

export const searchIndexOptions: Options<SearchDoc> = {
  fields: ["title", "content", "section"],
  storeFields: ["title", "pageTitle", "excerpt", "path", "section", "table"],
  searchOptions: { boost: { title: 2 }, fuzzy: SEARCH_FUZZINESS, prefix: true },
}

/** Terms shorter than this match whole words only while the reader types. */
const MIN_EXPANDED_TERM_LENGTH = 3

/** Scripts with thousands of characters, where two characters already narrow a prefix well. */
const IDEOGRAPHIC_TERM = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u

/**
 * One or two letters prefix-match most of an alphabetic index, which makes the first keystroke
 * the slowest query. Those terms match whole words until a third letter arrives. At that
 * length, fuzzy matching allows no typo anyway, so it only skips work.
 */
function isExpandedTerm(term: string): boolean {
  return [...term].length >= MIN_EXPANDED_TERM_LENGTH || IDEOGRAPHIC_TERM.test(term)
}

// Match MiniSearch's token boundaries so highlights also work on punctuated titles and code.
export const SEARCH_WORD = /[^\n\r\p{Z}\p{P}]+/gu

const SEARCH_SYNONYMS = new Map([
  ["admonition", "callout"],
  ["admonitions", "callouts"],
  ["aside", "callout"],
  ["asides", "callouts"],
])

function expandSynonym(term: string): string | string[] {
  const word = term.toLowerCase()
  const synonym = SEARCH_SYNONYMS.get(word)
  return synonym == null ? word : [word, synonym]
}

function getFuzziness(term: string): number | false {
  return isExpandedTerm(term) && !SEARCH_SYNONYMS.has(term) ? SEARCH_FUZZINESS : false
}

/** Options for queries typed into the search field. */
export const typedSearchOptions: SearchOptions = {
  prefix: (term) => isExpandedTerm(term),
  fuzzy: getFuzziness,
  processTerm: expandSynonym,
  // Table cells repeat the same terms in labels and descriptions, inflating their scores.
  boostDocument: (_id, _term, fields) => (fields?.table === true ? 0.8 : 1),
}

// MiniSearch needs two edits for an adjacent swap. It already allows two from eight letters on.
function canRetryTerm(term: string): boolean {
  const length = term.length
  return length >= 5 && length <= 7 && !SEARCH_SYNONYMS.has(term)
}

const looseSearchOptions: SearchOptions = {
  ...typedSearchOptions,
  fuzzy: (term) => (canRetryTerm(term) ? 2 : getFuzziness(term)),
}

export function searchDocumentation(index: MiniSearch<SearchDoc>, query: string): SearchResult[] {
  const matches = index.search(query, typedSearchOptions)
  if (matches.length > 0) return matches
  for (const [word] of query.matchAll(SEARCH_WORD)) {
    if (canRetryTerm(word.toLowerCase())) return index.search(query, looseSearchOptions)
  }
  return matches
}

/** The text shards of a locale's headings module, in record order. */
type SearchTextLoader = () => Promise<{ default: SearchTextShard }>

/**
 * A locale's search module. Site search loads one with `pages` and `text`. A module with complete
 * records, like `virtual:ardo/search-index`, has no text to load.
 */
type SearchModule = {
  default?: SearchDoc[]
  pages?: SearchHeadingsPage[]
  text?: SearchTextLoader[]
}

type SearchRecords = {
  docs: SearchDoc[]
  text: SearchTextLoader[]
  builder: typeof SearchBuilder
}

type LocaleSearch = {
  /** The headings' records, released once the index over the full text is ready. */
  records?: Promise<SearchRecords>
  first: Promise<MiniSearch<SearchDoc>>
  complete?: Promise<MiniSearch<SearchDoc>>
}

/** A loaded index, and whether it covers the full text or only titles and headings. */
export type LoadedSearchIndex = { index: MiniSearch<SearchDoc>; complete: boolean }

export type SearchIndexLoad = {
  /** The first index that can answer: titles and headings while the full text loads. */
  first: Promise<MiniSearch<SearchDoc>>
  /** The index over every record's full text. */
  complete: Promise<MiniSearch<SearchDoc>>
}

const searches = new Map<string, LocaleSearch>()
const loadedSearchIndexes = new Map<string, LoadedSearchIndex>()

/** The best index for `locale` loaded so far, so a query can run without waiting a tick. */
export function getLoadedSearchIndex(locale = ""): LoadedSearchIndex | undefined {
  return loadedSearchIndexes.get(locale)
}

/** Load the index over the full text on demand, allowing another attempt after a failure. */
export function loadSearchIndex(locale = ""): Promise<MiniSearch<SearchDoc>> {
  return loadSearchIndexes(locale).complete
}

/** Load only the titles and headings, for a reader who may be about to search. */
export function loadSearchHeadings(locale = ""): Promise<MiniSearch<SearchDoc>> {
  return getLocaleSearch(locale).first
}

/**
 * Load search in two steps. The headings arrive first and answer title and heading queries. The
 * text shards start once the headings have arrived, so they never compete with them, and an
 * index over the full text replaces the first one.
 */
export function loadSearchIndexes(locale = ""): SearchIndexLoad {
  const search = getLocaleSearch(locale)
  search.complete ??= loadCompleteIndex(locale, search)
  return { first: search.first, complete: search.complete }
}

function getLocaleSearch(locale: string): LocaleSearch {
  let search = searches.get(locale)
  if (search == null) {
    search = loadLocaleSearch(locale)
    searches.set(locale, search)
  }
  return search
}

function loadLocaleSearch(locale: string): LocaleSearch {
  const records = Promise.all([
    import("./build-search-index"),
    import("virtual:ardo/search-loaders"),
  ]).then(async ([builder, { default: loaders }]) => {
    const loader = loaders[locale] ?? loaders[""]
    if (loader == null) throw new Error(`No search index for locale: ${locale}`)
    const module: SearchModule = await loader()
    const docs =
      module.pages == null ? (module.default ?? []) : builder.decodeSearchHeadings(module.pages)
    return { docs, text: module.text ?? [], builder }
  })
  const first = records.then(async ({ docs, text, builder }) => {
    const index = await builder.buildSearchIndex(docs, searchIndexOptions)
    // The full text may have finished first on a fast connection.
    if (loadedSearchIndexes.get(locale)?.complete !== true) {
      loadedSearchIndexes.set(locale, { index, complete: text.length === 0 })
    }
    return index
  })
  const search: LocaleSearch = { records, first }
  first.catch(() => {
    if (searches.get(locale) === search) searches.delete(locale)
  })
  return search
}

function loadCompleteIndex(locale: string, search: LocaleSearch): Promise<MiniSearch<SearchDoc>> {
  const records = search.records ?? Promise.reject(new Error("Search records were released"))
  const complete = records.then(async ({ docs, text, builder }) => {
    const index =
      text.length === 0
        ? await search.first
        : await builder.buildSearchIndex(
            builder.completeSearchDocs(docs, await loadSearchText(text)),
            searchIndexOptions
          )
    loadedSearchIndexes.set(locale, { index, complete: true })
    // The full index answers every query now: let the headings' index and records go.
    search.records = undefined
    search.first = complete
    return index
  })
  // The headings keep answering, and the next query tries the text again.
  complete.catch(() => {
    if (search.complete === complete) search.complete = undefined
  })
  return complete
}

function loadSearchText(text: SearchTextLoader[]): Promise<SearchTextShard[]> {
  return Promise.all(
    text.map(async (load) => {
      const { default: shard } = await load()
      return shard
    })
  )
}
