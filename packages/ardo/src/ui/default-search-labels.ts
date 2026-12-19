import type { ArdoLabels } from "./labels"

export const defaultPartialResults = "Some results couldn't load."
export const defaultRetryPartial = "Try again"

export const defaultSearchLabels: ArdoLabels["search"] = {
  sectionLabel: (section) => section,
  clear: "Clear search",
  closeOverlay: "Close search",
  close: "to close results",
  escapeClear: "to clear the query",
  escapeCloseSearch: "to close search",
  label: "Search",
  loading: "Searching…",
  loadError: "Search could not load. Reload the page to try again.",
  navigate: "to navigate",
  noResults: (query) => `No results found for "${query}"`,
  partialResults: defaultPartialResults,
  placeholder: "Search...",
  resultCount: (count) => `${String(count)} ${count === 1 ? "result" : "results"}`,
  shownResultCount: (shown, total) => `${shown} of ${total} results`,
  results: "Search results",
  retry: "Reload search",
  retryPartial: defaultRetryPartial,
  select: "to select",
  showMore: "Show more results",
  tryAnotherQuery: "Try a different spelling or fewer words.",
}
