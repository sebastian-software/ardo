import type MiniSearch from "minisearch"
import type { Options, SearchOptions, SearchResult } from "minisearch"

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

const searchIndexes = new Map<string, Promise<MiniSearch<SearchDoc>>>()
const loadedSearchIndexes = new Map<string, MiniSearch<SearchDoc>>()

/** The index for `locale` once it has loaded, so a query can run without waiting a tick. */
export function getLoadedSearchIndex(locale = ""): MiniSearch<SearchDoc> | undefined {
  return loadedSearchIndexes.get(locale)
}

/** Load search on demand, allowing another attempt after a failed request. */
export function loadSearchIndex(locale = ""): Promise<MiniSearch<SearchDoc>> {
  const cached = searchIndexes.get(locale)
  if (cached != null) return cached
  const searchIndex = Promise.all([
    import("./build-search-index"),
    import("virtual:ardo/search-loaders"),
  ])
    .then(async ([{ buildSearchIndex }, { default: loaders }]) => {
      const loader = loaders[locale] ?? loaders[""]
      if (loader == null) throw new Error(`No search index for locale: ${locale}`)
      const { default: docs } = await loader()
      const index = await buildSearchIndex<SearchDoc>(docs, searchIndexOptions)
      loadedSearchIndexes.set(locale, index)
      return index
    })
    .catch((error: unknown) => {
      searchIndexes.delete(locale)
      throw error
    })
  searchIndexes.set(locale, searchIndex)
  return searchIndex
}
