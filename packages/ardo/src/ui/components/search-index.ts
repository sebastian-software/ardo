import type MiniSearch from "minisearch"
import type { Options, SearchOptions } from "minisearch"

export type SearchDoc = {
  id: string
  title: string
  pageTitle: string
  content: string
  excerpt: string
  path: string
  section?: string
}

/** Typo tolerance as a share of the term length. */
const SEARCH_FUZZINESS = 0.2

export const searchIndexOptions: Options<SearchDoc> = {
  fields: ["title", "content", "section"],
  storeFields: ["title", "pageTitle", "excerpt", "path", "section"],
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

/** Options for queries typed into the search field. */
export const typedSearchOptions: SearchOptions = {
  prefix: (term) => isExpandedTerm(term),
  fuzzy: (term) => (isExpandedTerm(term) ? SEARCH_FUZZINESS : false),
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
    import("./search-index-build"),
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
