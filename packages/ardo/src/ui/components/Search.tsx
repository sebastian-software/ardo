import { useCallback, useEffect, useId, useRef, useState } from "react"
import { navigateTo, useArdoHrefResolver } from "../../runtime/page-context"

import type { ArdoLabels } from "../labels"

import { useArdoLabels } from "../../runtime/hooks"
import { useArdoLocale } from "../../runtime/locale"
import { ChromeIcon } from "../chrome-icons"
import {
  getActiveSearchOptionId,
  getSearchKeyboardAction,
  getSearchOptionId,
  isComposingKeyEvent,
} from "./search-a11y"
import { useGlobalSearchShortcut, useOutsideClick, useSearchShortcutModifier } from "./search-hooks"
import { getLoadedSearchIndex, loadSearchIndex } from "./search-index"
import { consumeSearchRecoveryQuery, reloadSearch } from "./search-recovery"
import * as styles from "./Search.css"
import { SearchPopover } from "./SearchPopover"
import { normalizeSearchResults } from "./search-result-text"
import { type SearchMatch, SearchResults } from "./SearchResults"

export type ArdoSearchProps = {
  /** Placeholder text for the search input (default: "Search...") */
  placeholder?: string
  /** Focus the input on mount (used by the mobile search overlay). */
  autoFocus?: boolean
  /**
   * Focus this input on ⌘K / Ctrl+K (default: true). The header search turns
   * this off and handles the shortcut itself.
   */
  shortcut?: boolean
}

type SearchIndex = Awaited<ReturnType<typeof loadSearchIndex>>

function useSearch(locale: string) {
  const sectionLabel = useArdoLabels().search.sectionLabel
  const latestRequest = useRef(0)
  const [isOpen, setIsOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<SearchMatch[]>([])
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [status, setStatus] = useState<"loading" | "ready" | "error">("ready")

  const showResults = useCallback(
    (index: SearchIndex, searchQuery: string) => {
      setResults(normalizeSearchResults(index.search(searchQuery).slice(0, 10), sectionLabel))
      setStatus("ready")
    },
    [sectionLabel]
  )

  const search = useCallback(
    (searchQuery: string) => {
      setQuery(searchQuery)
      const request = ++latestRequest.current
      setSelectedIndex(0)
      if (!searchQuery.trim()) {
        setResults([])
        setIsOpen(false)
        setStatus("ready")
        return
      }
      setIsOpen(true)
      // A loaded index answers in the same render, so typing never flashes an empty popup.
      const loaded = getLoadedSearchIndex(locale)
      if (loaded != null) {
        showResults(loaded, searchQuery)
        return
      }
      // Only the first load waits. Earlier results stay visible until the new ones arrive.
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

  return { isOpen, setIsOpen, query, results, selectedIndex, setSelectedIndex, search, status }
}

type SearchState = ReturnType<typeof useSearch>

function SearchInput({
  inputRef,
  setInputRef,
  placeholder,
  query,
  hasQuery,
  onSearch,
  onKeyDown,
  onFocus,
  activeOptionId,
  expanded,
  listboxId,
  labels,
}: {
  inputRef: React.RefObject<HTMLInputElement | null>
  setInputRef: React.RefCallback<HTMLInputElement>
  placeholder: string
  query: string
  hasQuery: boolean
  onSearch: (q: string) => void
  onKeyDown: (e: React.KeyboardEvent) => void
  onFocus: () => void
  activeOptionId?: string
  expanded: boolean
  listboxId: string
  labels: ArdoLabels["search"]
}) {
  const shortcutModifier = useSearchShortcutModifier()
  return (
    <div className={styles.searchField}>
      <ChromeIcon name="search" />
      <input
        ref={setInputRef}
        type="text"
        className={styles.searchInput}
        placeholder={placeholder}
        value={query}
        onChange={(e) => {
          onSearch(e.target.value)
        }}
        onKeyDown={onKeyDown}
        onFocus={onFocus}
        aria-label={labels.label}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={expanded}
        aria-controls={listboxId}
        aria-activedescendant={activeOptionId}
        aria-haspopup="listbox"
      />
      {hasQuery && (
        <button
          type="button"
          className={styles.searchClear}
          onClick={(e) => {
            e.stopPropagation()
            onSearch("")
            inputRef.current?.focus()
          }}
          aria-label={labels.clear}
        >
          <ChromeIcon name="close" />
        </button>
      )}
      <span className={styles.searchKbd}>
        <kbd>{shortcutModifier}</kbd>
        <kbd>K</kbd>
      </span>
    </div>
  )
}

function useSearchA11y({
  expanded,
  results,
  selectedIndex,
}: {
  expanded: boolean
  results: SearchMatch[]
  selectedIndex: number
}) {
  const searchId = useId()
  const listboxId = `${searchId}-results`
  const getOptionId = (resultId: string, index: number) =>
    getSearchOptionId(listboxId, resultId, index)
  const activeOptionId = getActiveSearchOptionId({
    getOptionId,
    isOpen: expanded,
    results,
    selectedIndex,
  })

  return { activeOptionId, getOptionId, listboxId }
}

function useSearchInputRef(autoFocus: boolean) {
  const inputRef = useRef<HTMLInputElement>(null)
  const setInputRef = useCallback(
    (input: HTMLInputElement | null) => {
      inputRef.current = input
      if (input != null && autoFocus) input.focus()
    },
    [autoFocus]
  )
  return { inputRef, setInputRef }
}

function useSearchRecovery(
  inputRef: React.RefObject<HTMLInputElement | null>,
  search: (query: string) => void
) {
  useEffect(() => {
    const input = inputRef.current
    if (input == null || input.getClientRects().length === 0) return
    const query = consumeSearchRecoveryQuery()
    if (query == null) return
    search(query)
    input.focus()
  }, [inputRef, search])
}

function handleSearchKeyDown(
  e: React.KeyboardEvent,
  {
    expanded,
    resolveHref,
    state,
  }: { expanded: boolean; resolveHref: (to: string) => string; state: SearchState }
) {
  if (isComposingKeyEvent(e.nativeEvent)) return
  const action = getSearchKeyboardAction({
    key: e.key,
    results: state.results,
    selectedIndex: state.selectedIndex,
  })

  switch (action.type) {
    case "select-index":
      if (state.isOpen) {
        e.preventDefault()
        state.setSelectedIndex(action.index)
      }
      break
    case "navigate":
      e.preventDefault()
      navigateTo(resolveHref(action.path))
      state.setIsOpen(false)
      break
    // Escape closes the popup first, then clears the field. Focus stays in the input, and a
    // handled Escape is marked so a surrounding overlay doesn't close as well.
    case "close":
      if (expanded) {
        e.preventDefault()
        state.setIsOpen(false)
      } else if (state.query !== "") {
        e.preventDefault()
        state.search("")
      }
      break
    case "none":
      break
  }
}

/**
 * A search field with live results from the site's search index. The header renders it; use it
 * directly in a custom header.
 */
export function ArdoSearch({ placeholder, autoFocus = false, shortcut = true }: ArdoSearchProps) {
  const resolveHref = useArdoHrefResolver()
  const labels = useArdoLabels()
  const containerRef = useRef<HTMLDivElement>(null)
  const { inputRef, setInputRef } = useSearchInputRef(autoFocus)
  const locale = useArdoLocale()
  const state = useSearch(locale)
  useSearchRecovery(inputRef, state.search)
  const hasQuery = state.query.trim().length > 0
  const expanded = state.isOpen && hasQuery
  const searchA11y = useSearchA11y({
    expanded,
    results: state.results,
    selectedIndex: state.selectedIndex,
  })

  useGlobalSearchShortcut(inputRef, state.setIsOpen, shortcut)
  useOutsideClick({
    containerRef,
    popoverClass: styles.searchPopover,
    isOpen: state.isOpen,
    setIsOpen: state.setIsOpen,
  })

  const handleKeyDown = (e: React.KeyboardEvent) => {
    handleSearchKeyDown(e, { expanded, resolveHref, state })
  }

  return (
    <div
      className={styles.search}
      ref={containerRef}
      data-expanded={expanded ? "true" : "false"}
      onMouseDown={() => inputRef.current?.focus()}
    >
      <SearchInput
        inputRef={inputRef}
        setInputRef={setInputRef}
        placeholder={placeholder ?? labels.search.placeholder}
        query={state.query}
        hasQuery={hasQuery}
        onSearch={state.search}
        onKeyDown={handleKeyDown}
        onFocus={() => {
          // Start loading the index while the reader types the first letters.
          void loadSearchIndex(locale).catch(() => {
            // A query shows the error and a retry action; prefetch stays quiet.
          })
          if (hasQuery) state.setIsOpen(true)
        }}
        activeOptionId={searchA11y.activeOptionId}
        expanded={expanded}
        listboxId={searchA11y.listboxId}
        labels={labels.search}
      />
      {expanded && (
        <SearchPopover anchorRef={containerRef}>
          <SearchResults
            getOptionId={searchA11y.getOptionId}
            listboxId={searchA11y.listboxId}
            results={state.results}
            selectedIndex={state.selectedIndex}
            query={state.query}
            labels={labels.search}
            status={state.status}
            onRetry={() => reloadSearch(state.query)}
            onClose={() => {
              state.setIsOpen(false)
            }}
          />
        </SearchPopover>
      )}
    </div>
  )
}
