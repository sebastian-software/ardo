import { useCallback, useEffect, useId, useRef } from "react"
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
import { loadSearchHeadings } from "./search-index"
import { consumeSearchRecoveryQuery, reloadSearch } from "./search-recovery"
import { type SearchOption, type SearchState, useSearch } from "./search-state"
import * as styles from "./Search.css"
import { SearchPopover } from "./SearchPopover"
import { SearchEscapeHint, SearchResults } from "./SearchResults"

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
  escapeHintId,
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
  escapeHintId?: string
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
        aria-describedby={escapeHintId}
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
  results: SearchOption[]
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

  return { activeOptionId, getOptionId, listboxId, escapeHintId: `${searchId}-escape` }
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

/**
 * Load the search text again, keeping focus in the field. A second failure may be a browser that
 * keeps a failed module, so it reloads the page with the query instead.
 */
function retryPartial(inputRef: React.RefObject<HTMLInputElement | null>, state: SearchState) {
  if (state.retriedText) {
    reloadSearch(state.query)
    return
  }
  inputRef.current?.focus()
  state.retryText()
}

/** Keys that act on the results, so a query still waiting for a pause runs first. */
const RESULT_KEYS = new Set(["ArrowDown", "ArrowUp", "Enter"])

function handleSearchKeyDown(
  e: React.KeyboardEvent,
  {
    expanded,
    resolveHref,
    state,
  }: { expanded: boolean; resolveHref: (to: string) => string; state: SearchState }
) {
  if (isComposingKeyEvent(e.nativeEvent)) return
  // Act on the text in the field, even when the reader didn't pause before pressing the key.
  const results = (RESULT_KEYS.has(e.key) ? state.flush() : undefined) ?? state.options
  const action = getSearchKeyboardAction({
    key: e.key,
    results,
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
    case "show-more":
      e.preventDefault()
      state.showMore()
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
export function ArdoSearch(props: ArdoSearchProps) {
  return <SearchField {...props} />
}

export function SearchField({
  placeholder,
  autoFocus = false,
  shortcut = true,
  inDialog = false,
}: ArdoSearchProps & { inDialog?: boolean }) {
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
    results: state.options,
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
          // Start loading the headings while the reader types the first letters. The text
          // waits for a query.
          void loadSearchHeadings(locale).catch(() => {
            // A query shows the error and a retry action; prefetch stays quiet.
          })
          if (hasQuery) state.setIsOpen(true)
        }}
        activeOptionId={searchA11y.activeOptionId}
        expanded={expanded}
        listboxId={searchA11y.listboxId}
        escapeHintId={expanded || inDialog ? searchA11y.escapeHintId : undefined}
        labels={labels.search}
      />
      {inDialog && !expanded && (
        <div className={styles.searchDialogHint}>
          <SearchEscapeHint
            id={searchA11y.escapeHintId}
            label={state.query === "" ? labels.search.escapeCloseSearch : labels.search.escapeClear}
          />
        </div>
      )}
      {expanded && (
        <SearchPopover anchorRef={containerRef}>
          <SearchResults
            getOptionId={searchA11y.getOptionId}
            listboxId={searchA11y.listboxId}
            results={state.results}
            total={state.totalResults}
            escapeHintId={searchA11y.escapeHintId}
            selectedIndex={state.selectedIndex}
            query={state.resultsQuery}
            labels={labels.search}
            status={state.status}
            onRetry={() => reloadSearch(state.query)}
            onRetryPartial={state.partial ? () => retryPartial(inputRef, state) : undefined}
            partialReload={state.retriedText}
            onShowMore={() => {
              inputRef.current?.focus()
              state.showMore()
            }}
            onClose={() => {
              state.setIsOpen(false)
            }}
          />
        </SearchPopover>
      )}
    </div>
  )
}
