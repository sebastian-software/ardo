import { useEffect, useMemo, useRef } from "react"
import { ArdoLink } from "../../runtime/page"

import type { ArdoLabels } from "../labels"

import { defaultPartialResults, defaultRetryPartial } from "../default-search-labels"

import { ArdoOwlMark } from "../OwlMark"
import { getSearchTextParts, type SearchMatch } from "./search-result-text"
import { SHOW_MORE_OPTION } from "./search-state"
import * as styles from "./Search.css"

export function SearchResults({
  getOptionId,
  listboxId,
  results,
  total,
  selectedIndex,
  query,
  labels,
  escapeHintId,
  onClose,
  onShowMore,
  status = "ready",
  onRetry,
  onRetryPartial,
  partialReload = false,
}: SearchResultsProps) {
  const resultsRef = useRef<HTMLUListElement>(null)
  const groups = useMemo(() => groupVisibleResults(results), [results])
  const hasMore = results.length < total

  useEffect(() => {
    const selectedOption = resultsRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')
    selectedOption?.scrollIntoView({ block: "nearest" })
  }, [selectedIndex, results])

  const count = hasMore ? labels.shownResultCount(results.length, total) : labels.resultCount(total)
  const statusText = getStatusText({
    count,
    labels,
    partial: onRetryPartial != null,
    query,
    results,
    status,
  })

  return (
    <>
      <div className={styles.searchStatus} role="status" aria-live="polite" aria-atomic="true">
        {statusText}
      </div>
      <ul
        ref={resultsRef}
        id={listboxId}
        className={styles.searchResults}
        role="listbox"
        aria-label={labels.results}
        aria-busy={status === "loading"}
      >
        {groups.map(({ index, matches }) => (
          <SearchGroup
            key={matches[0].pagePath}
            {...{ index, matches, getOptionId, labels, onClose, selectedIndex }}
          />
        ))}
        {hasMore && (
          <li role="presentation">
            <button
              type="button"
              id={getOptionId(SHOW_MORE_OPTION.id, results.length)}
              role="option"
              tabIndex={-1}
              aria-selected={selectedIndex === results.length}
              className={styles.searchMore}
              onClick={onShowMore}
            >
              {labels.showMore}
            </button>
          </li>
        )}
      </ul>
      {results.length === 0 && <SearchNoResults {...{ labels, onRetry, status, statusText }} />}
      {results.length > 0 && onRetryPartial != null && (
        <SearchPartialNotice labels={labels} onRetry={onRetryPartial} reload={partialReload} />
      )}
      <div className={styles.searchFooter}>
        {results.length > 0 && (
          <>
            <span>{count}</span>
            <span>
              <kbd>↑</kbd> <kbd>↓</kbd> {labels.navigate}
            </span>
            <span>
              <kbd>↵</kbd> {labels.select}
            </span>
          </>
        )}
        <SearchEscapeHint id={escapeHintId} label={labels.close} />
      </div>
    </>
  )
}

function getStatusText({
  count,
  labels,
  partial,
  query,
  results,
  status,
}: Pick<SearchResultsProps, "labels" | "query" | "results" | "status"> & {
  count: string
  partial: boolean
}): string {
  if (status === "loading") return labels.loading
  if (status === "error") return labels.loadError
  if (results.length === 0) return labels.noResults(query)
  return partial ? `${count}. ${labels.partialResults ?? defaultPartialResults}` : count
}

function SearchNoResults({
  labels,
  onRetry,
  status,
  statusText,
}: Pick<SearchResultsProps, "labels" | "onRetry" | "status"> & { statusText: string }) {
  return (
    <div className={styles.searchNoResults}>
      <ArdoOwlMark size={36} className={styles.searchNoResultsOwl} />
      <span>{statusText}</span>
      {status === "ready" && <span>{labels.tryAnotherQuery}</span>}
      {status === "error" && onRetry != null && (
        <button type="button" className={styles.searchRetry} onClick={onRetry}>
          {labels.retry}
        </button>
      )}
    </div>
  )
}

/** Results from titles and headings only, because the text failed to load. */
function SearchPartialNotice({
  labels,
  onRetry,
  reload,
}: {
  labels: ArdoLabels["search"]
  onRetry: () => void
  reload: boolean
}) {
  return (
    <div className={styles.searchPartial}>
      <span>{labels.partialResults ?? defaultPartialResults}</span>
      <button type="button" className={styles.searchRetry} onClick={onRetry}>
        {reload ? labels.retry : (labels.retryPartial ?? defaultRetryPartial)}
      </button>
    </div>
  )
}

/** Each page's matches are contiguous and keep their positions in keyboard order. */
function groupVisibleResults(results: SearchMatch[]) {
  const groups: Array<{ index: number; matches: SearchMatch[] }> = []
  for (const [index, result] of results.entries()) {
    const previous = groups.at(-1)
    if (previous?.matches[0]?.pagePath === result.pagePath) previous.matches.push(result)
    else groups.push({ index, matches: [result] })
  }
  return groups
}

export function SearchEscapeHint({ id, label }: { id: string; label: string }) {
  return (
    <span id={id} className={styles.searchEscapeHint}>
      <kbd>esc</kbd> {label}
    </span>
  )
}

function SearchPageTitle({
  title,
  section,
  terms,
}: {
  title: string
  section?: string
  terms: ReadonlySet<string>
}) {
  return (
    <>
      <span className={styles.searchResultTitle}>
        <HighlightedText text={title} terms={terms} />
      </span>
      {section && <span className={styles.searchResultSection}>{section}</span>}
    </>
  )
}

function HighlightedText({
  text,
  terms,
  excerpt,
}: {
  text: string
  terms: ReadonlySet<string>
  excerpt?: boolean
}) {
  return getSearchTextParts(text, terms, excerpt).map((part) =>
    part.highlighted ? (
      <mark className={styles.searchHighlight} key={part.start}>
        {part.text}
      </mark>
    ) : (
      part.text
    )
  )
}

type SearchResultsProps = {
  getOptionId: (resultId: string, index: number) => string
  listboxId: string
  results: SearchMatch[]
  total: number
  selectedIndex: number
  query: string
  labels: ArdoLabels["search"]
  escapeHintId: string
  onClose: () => void
  onShowMore: () => void
  status?: "loading" | "ready" | "error"
  onRetry?: () => void
  /** Present when the text failed to load: the results come from titles and headings only. */
  onRetryPartial?: () => void
  /** The text failed again after a retry, so the notice offers a page reload. */
  partialReload?: boolean
}
function SearchGroup({
  index,
  matches,
  getOptionId,
  labels,
  onClose,
  selectedIndex,
}: Pick<SearchResultsProps, "getOptionId" | "labels" | "onClose" | "selectedIndex"> & {
  index: number
  matches: SearchMatch[]
}) {
  const first = matches[0]
  const section = first.section == null ? undefined : labels.sectionLabel(first.section)
  const name = section ? `${first.pageTitle} · ${section}` : first.pageTitle
  return (
    <li role="group" aria-label={name} className={styles.searchGroup}>
      {first.path !== first.pagePath && (
        <div className={styles.searchGroupHeading} aria-hidden="true">
          <SearchPageTitle title={first.pageTitle} section={section} terms={first.terms} />
        </div>
      )}
      <ul className={styles.searchGroupList} role="presentation">
        {matches.map((result, offset) => {
          const selected = index + offset === selectedIndex
          const isPage = result.path === result.pagePath
          return (
            <li key={result.id} role="presentation">
              <ArdoLink
                id={getOptionId(result.id, index + offset)}
                to={result.path}
                role="option"
                aria-selected={selected}
                className={isPage ? styles.searchResult : styles.searchHeadingResult}
                onClick={onClose}
              >
                <SearchPageTitle
                  title={result.title}
                  section={isPage ? section : undefined}
                  terms={result.terms}
                />
                {result.excerpt && (
                  <span className={styles.searchResultExcerpt}>
                    <HighlightedText text={result.excerpt} terms={result.terms} excerpt />
                  </span>
                )}
              </ArdoLink>
            </li>
          )
        })}
      </ul>
    </li>
  )
}
