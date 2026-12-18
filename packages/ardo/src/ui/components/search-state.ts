import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import {
  getLoadedSearchIndex,
  type LoadedSearchIndex,
  loadSearchIndexes,
  searchDocumentation,
} from "./search-index"
import { groupSearchMatches, type SearchMatch } from "./search-result-text"

/** Quiet time after a keystroke before the query runs, so typing a word runs one search. */
export const SEARCH_DEBOUNCE_MS = 120

type SearchStatus = "loading" | "ready" | "error"
/** Results on screen and the query they answer. */
type ShownResults = { matches: SearchMatch[]; query: string }
/** The request and index the results on screen came from. */
type ShownSource = { request: number; index?: LoadedSearchIndex["index"]; matches: SearchMatch[] }

const SEARCH_PAGE_SIZE = 10
export const SHOW_MORE_OPTION = { id: "show-more", path: undefined }
export type SearchOption = SearchMatch | typeof SHOW_MORE_OPTION

function getVisibleResults(matches: SearchMatch[], limit: number) {
  const visible = matches.slice(0, limit)
  const hasMore = visible.length < matches.length
  const options = hasMore ? [...visible, SHOW_MORE_OPTION] : visible
  return { visible, hasMore, options }
}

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

/** Where the reader's selection goes when refined results replace the ones on screen. */
function findSelection(previous: SearchMatch[], matches: SearchMatch[], selected: number): number {
  const id = previous[selected]?.id
  const next = matches.findIndex((match) => match.id === id)
  return next === -1 || next >= SEARCH_PAGE_SIZE ? 0 : next
}

/** Results on screen, the reader's selection, and the request and index they came from. */
function useShownResults() {
  const hasShownResultsRef = useRef(false)
  const sourceRef = useRef<ShownSource>({ request: -1, matches: [] })
  const [shown, setShown] = useState(NO_RESULTS)
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [limit, setLimit] = useState(SEARCH_PAGE_SIZE)
  const [status, setStatus] = useState<SearchStatus>("ready")

  const showResults = useCallback(
    ({ index, complete }: LoadedSearchIndex, searchQuery: string, request: number) => {
      const matches = groupSearchMatches(searchDocumentation(index, searchQuery))
      const previous = sourceRef.current
      // The full text refines the same query: keep the reader's selection on its result.
      if (previous.request === request) {
        setSelectedIndex((selected) => findSelection(previous.matches, matches, selected))
      }
      sourceRef.current = { request, index, matches }
      hasShownResultsRef.current = true
      setShown({ matches, query: searchQuery })
      setLimit(SEARCH_PAGE_SIZE)
      // No title or heading matches yet: the full text may still have some.
      setStatus(matches.length === 0 && !complete ? "loading" : "ready")
      return getVisibleResults(matches, SEARCH_PAGE_SIZE).options
    },
    []
  )

  return {
    hasShownResultsRef,
    sourceRef,
    shown,
    setShown,
    selectedIndex,
    setSelectedIndex,
    limit,
    setLimit,
    status,
    setStatus,
    showResults,
  }
}

/**
 * Query state for one search field. Typing updates the field at once and runs the query once
 * the reader pauses. Results already on screen stay until the new ones arrive. `flush` runs a
 * waiting query now, so Enter and the arrow keys act on the text in the field.
 */
export function useSearch(locale: string) {
  const latestRequest = useRef(0)
  const { cancel: cancelPending, schedule, take } = usePendingQuery()
  const [isOpen, setIsOpen] = useState(false)
  const [query, setQuery] = useState("")
  const {
    hasShownResultsRef,
    sourceRef,
    shown,
    setShown,
    selectedIndex,
    setSelectedIndex,
    limit,
    setLimit,
    status,
    setStatus,
    showResults,
  } = useShownResults()

  const runSearch = useCallback(
    (searchQuery: string): SearchOption[] | undefined => {
      const request = latestRequest.current
      const loaded = getLoadedSearchIndex(locale)
      if (loaded?.complete === true) return showResults(loaded, searchQuery, request)
      const isCurrent = () => latestRequest.current === request
      // Titles and headings answer first. The full text replaces them when it arrives.
      const { first, complete } = loadSearchIndexes(locale)
      const showBest = () => {
        const best = getLoadedSearchIndex(locale)
        const shownFrom = sourceRef.current
        const isNew = shownFrom.request !== request || shownFrom.index !== best?.index
        if (isCurrent() && best != null && isNew) showResults(best, searchQuery, request)
      }
      complete.then(showBest, () => {
        // Results from the headings stay, and the next query loads the text again.
        if (isCurrent() && sourceRef.current.matches.length === 0) setStatus("error")
      })
      if (loaded != null) return showResults(loaded, searchQuery, request)
      // Only the first load waits.
      setStatus("loading")
      first.then(showBest, () => {
        if (isCurrent()) setStatus("error")
      })
    },
    [locale, setStatus, showResults, sourceRef]
  )

  const search = useCallback(
    (searchQuery: string) => {
      setQuery(searchQuery)
      latestRequest.current++
      setSelectedIndex(0)
      setIsOpen(searchQuery.trim() !== "")
      if (searchQuery.trim() === "") {
        cancelPending()
        hasShownResultsRef.current = false
        setShown(NO_RESULTS)
        setStatus("ready")
        return
      }
      // A fresh popup has nothing to keep on screen while the query waits.
      if (!hasShownResultsRef.current) setStatus("loading")
      schedule(searchQuery, runSearch)
    },
    [cancelPending, hasShownResultsRef, runSearch, schedule, setSelectedIndex, setShown, setStatus]
  )

  /** Run a waiting query now. Returns its results when the index could answer at once. */
  const flush = useCallback((): SearchOption[] | undefined => {
    const waiting = take()
    return waiting == null ? undefined : runSearch(waiting)
  }, [runSearch, take])

  const page = useMemo(() => getVisibleResults(shown.matches, limit), [shown, limit])
  return {
    isOpen,
    setIsOpen,
    query,
    results: page.visible,
    totalResults: shown.matches.length,
    options: page.options,
    showMore() {
      if (!page.hasMore) return
      // The row's index becomes the first newly revealed result.
      setSelectedIndex(page.visible.length)
      setLimit(limit + SEARCH_PAGE_SIZE)
    },
    resultsQuery: shown.query,
    selectedIndex,
    setSelectedIndex,
    search,
    flush,
    status,
  }
}

export type SearchState = ReturnType<typeof useSearch>
