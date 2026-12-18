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
type ShownSource = {
  request: number
  index?: LoadedSearchIndex["index"]
  matches: SearchMatch[]
  complete?: boolean
}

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

/** A ref that follows `value` after each render, for callbacks that must not change. */
function useLatestRef<T>(value: T) {
  const ref = useRef(value)
  useEffect(() => {
    ref.current = value
  })
  return ref
}

/** The smallest page limit that shows the result at `index`. */
function limitShowing(index: number): number {
  return Math.ceil((index + 1) / SEARCH_PAGE_SIZE) * SEARCH_PAGE_SIZE
}

type Place = { selectedIndex: number; limit: number }

/** The reader's place in refined results: the same result, or "Show more", and the pages shown. */
function keepPlace({ selectedIndex, limit }: Place, before: SearchMatch[], after: SearchMatch[]) {
  if (selectedIndex >= limit && before.length > limit) {
    // "Show more" is selected. It stays selected while there is more to show.
    return { selectedIndex: after.length > limit ? limit : 0, limit }
  }
  const id = before[selectedIndex]?.id
  const kept = Math.max(
    0,
    after.findIndex((match) => match.id === id)
  )
  return { selectedIndex: kept, limit: Math.max(limit, limitShowing(kept)) }
}

/**
 * Results on screen, the reader's selection and page limit, and where the results came from.
 * Results for one request can arrive twice, from the headings and then from the full text, and
 * the text can fail before or after the headings answer. Status follows from what is known for
 * the request, so the order of those events does not matter.
 */
export function useShownResults() {
  const hasShownResultsRef = useRef(false)
  const sourceRef = useRef<ShownSource>({ request: -1, matches: [] })
  /** The latest request whose text failed to load. */
  const textFailedRef = useRef(-1)
  const [shown, setShown] = useState(NO_RESULTS)
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [limit, setLimit] = useState(SEARCH_PAGE_SIZE)
  const [status, setStatus] = useState<SearchStatus>("ready")
  const [partial, setPartial] = useState(false)
  // Refined results keep the reader's place, which the callbacks read from here.
  const placeRef = useLatestRef({ selectedIndex, limit })

  const updateStatus = useCallback((request: number) => {
    const { complete, matches } = sourceRef.current
    if (sourceRef.current.request !== request) return
    const textFailed = !complete && textFailedRef.current === request
    // No title or heading matches yet: wait for the text, unless it failed.
    setStatus(matches.length > 0 || complete ? "ready" : textFailed ? "error" : "loading")
    setPartial(textFailed && matches.length > 0)
  }, [])

  const showResults = useCallback(
    ({ index, complete }: LoadedSearchIndex, searchQuery: string, request: number) => {
      const matches = groupSearchMatches(searchDocumentation(index, searchQuery))
      const previous = sourceRef.current
      sourceRef.current = { request, index, matches, complete }
      if (previous.request === request) {
        // The full text refines the same query: keep the selected result and the pages shown.
        const place = keepPlace(placeRef.current, previous.matches, matches)
        setSelectedIndex(place.selectedIndex)
        setLimit(place.limit)
      } else {
        setLimit(SEARCH_PAGE_SIZE)
      }
      hasShownResultsRef.current = true
      setShown({ matches, query: searchQuery })
      updateStatus(request)
      return getVisibleResults(matches, SEARCH_PAGE_SIZE).options
    },
    [placeRef, updateStatus]
  )

  /** An empty field: no results, nothing loading, and nothing to keep on screen. */
  const clearResults = useCallback(() => {
    hasShownResultsRef.current = false
    sourceRef.current = { request: -1, matches: [] }
    setShown(NO_RESULTS)
    setStatus("ready")
    setPartial(false)
  }, [])

  /** A query waits for the reader to pause. A fresh popup has nothing to keep on screen. */
  const beginQuery = useCallback(() => {
    if (!hasShownResultsRef.current) setStatus("loading")
  }, [])

  /** The text for `request` failed: show what the headings found, or the error. */
  const failText = useCallback(
    (request: number) => {
      textFailedRef.current = request
      updateStatus(request)
    },
    [updateStatus]
  )

  return {
    beginQuery,
    clearResults,
    sourceRef,
    textFailedRef,
    shown,
    selectedIndex,
    setSelectedIndex,
    limit,
    setLimit,
    status,
    setStatus,
    partial,
    setPartial,
    showResults,
    failText,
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
  /** The text already failed after a retry, so the next failure offers a page reload. */
  const [retriedText, setRetriedText] = useState(false)
  const shownResults = useShownResults()
  const { sourceRef, textFailedRef, shown, limit, setLimit, setSelectedIndex } = shownResults
  const { setStatus, setPartial, showResults, failText } = shownResults
  const { beginQuery, clearResults } = shownResults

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
        // The headings' results stay with a notice. Retrying loads the text again.
        if (isCurrent()) failText(request)
      })
      if (loaded != null) return showResults(loaded, searchQuery, request)
      // Only the first load waits.
      setStatus("loading")
      first.then(showBest, () => {
        if (isCurrent()) setStatus("error")
      })
    },
    [failText, locale, setStatus, showResults, sourceRef]
  )

  /** Load the text again after it failed, keeping the results and selection on screen. */
  const retryText = useCallback(() => {
    textFailedRef.current = -1
    setPartial(false)
    setRetriedText(true)
    // A query still waiting for the reader to pause is the one in the field: run that.
    runSearch(take() ?? shown.query)
  }, [runSearch, setPartial, shown.query, take, textFailedRef])

  const search = useCallback(
    (searchQuery: string) => {
      setQuery(searchQuery)
      latestRequest.current++
      setSelectedIndex(0)
      setIsOpen(searchQuery.trim() !== "")
      if (searchQuery.trim() === "") {
        cancelPending()
        clearResults()
        return
      }
      beginQuery()
      schedule(searchQuery, runSearch)
    },
    [beginQuery, cancelPending, clearResults, runSearch, schedule, setSelectedIndex]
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
    selectedIndex: shownResults.selectedIndex,
    setSelectedIndex,
    search,
    flush,
    status: shownResults.status,
    /** The text failed to load, so the results come from titles and headings only. */
    partial: shownResults.partial,
    retryText,
    retriedText,
  }
}

export type SearchState = ReturnType<typeof useSearch>
