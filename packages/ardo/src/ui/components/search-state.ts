import { useCallback, useEffect, useRef, useState } from "react"

import { useArdoLabels } from "../../runtime/hooks"
import { getLoadedSearchIndex, loadSearchIndex, typedSearchOptions } from "./search-index"
import { normalizeSearchResults } from "./search-result-text"
import type { SearchMatch } from "./SearchResults"

/** Quiet time after a keystroke before the query runs, so typing a word runs one search. */
export const SEARCH_DEBOUNCE_MS = 120

type SearchStatus = "loading" | "ready" | "error"
type SearchIndex = Awaited<ReturnType<typeof loadSearchIndex>>
/** Results on screen and the query they answer. */
type ShownResults = { matches: SearchMatch[]; query: string }

const NO_RESULTS: ShownResults = { matches: [], query: "" }

/** A query waiting for the reader to pause. */
function usePendingQuery() {
  const pending = useRef<{ query: string; timer: ReturnType<typeof setTimeout> } | null>(null)
  const cancel = useCallback(() => {
    if (pending.current != null) clearTimeout(pending.current.timer)
    pending.current = null
  }, [])
  const schedule = useCallback(
    (query: string, run: (query: string) => void) => {
      cancel()
      const timer = setTimeout(() => {
        pending.current = null
        run(query)
      }, SEARCH_DEBOUNCE_MS)
      pending.current = { query, timer }
    },
    [cancel]
  )
  /** Cancel the waiting query and return it, so the caller can run it now. */
  const take = useCallback(() => {
    const query = pending.current?.query
    cancel()
    return query
  }, [cancel])
  useEffect(() => cancel, [cancel])
  return { cancel, schedule, take }
}

/**
 * Query state for one search field. Typing updates the field at once and runs the query once
 * the reader pauses. Results already on screen stay until the new ones arrive. `flush` runs a
 * waiting query now, so Enter and the arrow keys act on the text in the field.
 */
export function useSearch(locale: string) {
  const sectionLabel = useArdoLabels().search.sectionLabel
  const latestRequest = useRef(0)
  const hasShownResults = useRef(false)
  const { cancel: cancelPending, schedule, take } = usePendingQuery()
  const [isOpen, setIsOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [shown, setShown] = useState(NO_RESULTS)
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [status, setStatus] = useState<SearchStatus>("ready")

  const showResults = useCallback(
    (index: SearchIndex, searchQuery: string) => {
      const matches = index.search(searchQuery, typedSearchOptions).slice(0, 10)
      const normalized = normalizeSearchResults(matches, sectionLabel)
      hasShownResults.current = true
      setShown({ matches: normalized, query: searchQuery })
      setStatus("ready")
      return normalized
    },
    [sectionLabel]
  )

  const runSearch = useCallback(
    (searchQuery: string): SearchMatch[] | undefined => {
      const request = latestRequest.current
      const loaded = getLoadedSearchIndex(locale)
      if (loaded != null) return showResults(loaded, searchQuery)
      // Only the first load waits.
      setStatus("loading")
      void loadSearchIndex(locale)
        .then((index) => {
          if (latestRequest.current === request) showResults(index, searchQuery)
        })
        .catch(() => {
          if (latestRequest.current === request) setStatus("error")
        })
    },
    [locale, showResults]
  )

  const search = useCallback(
    (searchQuery: string) => {
      setQuery(searchQuery)
      latestRequest.current++
      setSelectedIndex(0)
      setIsOpen(searchQuery.trim() !== "")
      if (searchQuery.trim() === "") {
        cancelPending()
        hasShownResults.current = false
        setShown(NO_RESULTS)
        setStatus("ready")
        return
      }
      // A fresh popup has nothing to keep on screen while the query waits.
      if (!hasShownResults.current) setStatus("loading")
      schedule(searchQuery, runSearch)
    },
    [cancelPending, runSearch, schedule]
  )

  /** Run a waiting query now. Returns its results when the index could answer at once. */
  const flush = useCallback((): SearchMatch[] | undefined => {
    const waiting = take()
    return waiting == null ? undefined : runSearch(waiting)
  }, [runSearch, take])

  return {
    isOpen,
    setIsOpen,
    query,
    results: shown.matches,
    resultsQuery: shown.query,
    selectedIndex,
    setSelectedIndex,
    search,
    flush,
    status,
  }
}

export type SearchState = ReturnType<typeof useSearch>
