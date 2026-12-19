// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import type { ArdoLabels } from "./labels"

import { groupSearchMatches } from "./components/search-result-text"
import { SearchResults } from "./components/SearchResults"
import { resolveArdoLabels } from "./labels"

afterEach(cleanup)

/**
 * A complete label set written against Ardo 6.13.1, without the keys added since. Assigning it to
 * `ArdoLabels` is the type test: a new required key breaks this file under `pnpm typecheck`.
 */
const v6Labels: ArdoLabels = {
  page: {
    edit: "Edit this page",
    lastUpdated: "Last updated",
    next: "Next",
    previous: "Previous",
    navigation: "Page navigation",
    label: "Page",
    copyMarkdown: "Copy page",
    viewMarkdown: "View as Markdown",
    copyMarkdownFailed: "Copying failed. Open the Markdown version instead.",
    sectionLink: (heading) => `Link to section: ${heading}`,
  },
  publication: {
    authors: "Authors",
    tags: "Tags",
    subscribeVia: "Subscribe via",
    or: "or",
    updated: "Updated",
    noPosts: "No posts yet.",
    recentPosts: "Latest articles",
    allPosts: "All articles",
  },
  breadcrumb: {
    label: "Breadcrumb",
  },
  container: {
    tip: "TIP",
    warning: "WARNING",
    danger: "DANGER",
    info: "INFO",
    note: "NOTE",
  },
  banner: {
    dismiss: "Dismiss banner",
  },
  compareSlider: {
    name: (label, first, second) => `${label}: ${first} left of the divider, ${second} right of it`,
    value: ({ first, firstPercent, second, secondPercent }) =>
      `${first} ${firstPercent}%, ${second} ${secondPercent}%`,
  },
  fileTree: {
    label: "File tree",
    folder: "Folder",
    file: "File",
  },
  copyButton: {
    copy: "Copy",
    copied: "Copied!",
    copyCode: "Copy code",
    copyFailed: "Copying failed. Copy the selected code below manually.",
    manualCode: "Code to copy manually",
  },
  codeGroup: {
    tab: (index) => `Tab ${String(index)}`,
  },
  errorPage: {
    status: (status) => (status == null ? "Error" : `Error ${String(status)}`),
    notFoundTitle: "This page wandered off",
    notFoundDescription:
      "The page you were looking for has moved, been renamed, or never existed. The owl is on the case.",
    errorTitle: "Something went wrong",
    errorDescription:
      "An unexpected error happened while loading this page. Try again, or head back to safer ground.",
    home: "Back to home",
    reload: "Reload",
    details: "Technical details",
  },
  features: {
    learnMore: "Learn more",
    learnMoreAbout: (title) => `Learn more about ${title}`,
  },
  footer: {
    builtOn: "Built on",
    builtWithArdo: "Built with Ardo",
    sponsoredBy: "Sponsored by",
  },
  header: {
    toggleMenu: "Toggle menu",
    navigation: "Site navigation",
  },
  layout: {
    skipToContent: "Skip to content",
  },
  mobilePanel: {
    closeMenu: "Close menu",
    home: "Home",
    navigationMenu: "Navigation menu",
    titledNavigationMenu: (title) => `${title} navigation menu`,
  },
  search: {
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
    placeholder: "Search...",
    resultCount: (count) => `${String(count)} ${count === 1 ? "result" : "results"}`,
    shownResultCount: (shown, total) => `${shown} of ${total} results`,
    results: "Search results",
    retry: "Reload search",
    select: "to select",
    showMore: "Show more results",
    tryAnotherQuery: "Try a different spelling or fewer words.",
  },
  sidebar: {
    collapse: "Collapse",
    expand: "Expand",
    sections: "Documentation sections",
    mainNavigation: "Docs navigation",
  },
  siteControls: {
    appearance: "Appearance",
    language: "Language",
    links: "Links",
    version: "Version",
    untranslatedPage:
      "This page has not been translated yet. You are reading the original version.",
    olderVersion: (version) => `You are reading the documentation for ${version}.`,
    latestVersion: (version) => `Go to the latest version (${version})`,
  },
  theme: {
    toggle: "Toggle theme",
    light: "Switch to light theme",
    dark: "Switch to dark theme",
    system: "Switch to system theme",
    fixed: (mode) => `Theme fixed to ${mode}`,
  },
  toc: {
    label: "On this page",
    navLabel: "Table of contents",
  },
}

function renderPartialResults(labels: ArdoLabels["search"], partialReload = false) {
  return render(
    <SearchResults
      getOptionId={(id) => id}
      labels={labels}
      listboxId="search-results"
      escapeHintId="search-escape"
      onClose={() => void 0}
      onShowMore={() => void 0}
      onRetryPartial={() => void 0}
      partialReload={partialReload}
      query="guide"
      results={groupSearchMatches([{ id: "guide", title: "Guide", path: "/guide" }])}
      total={1}
      selectedIndex={0}
    />
  )
}

describe("labels written for Ardo 6", () => {
  it("still resolve as a complete label set", () => {
    expect(resolveArdoLabels(v6Labels).search.placeholder).toBe("Search...")
  })

  it("fall back to the English partial-results notice and retry button", () => {
    renderPartialResults(v6Labels.search)

    expect(screen.getByRole("status").textContent).toBe("1 result. Some results couldn't load.")
    expect(screen.getByText("Some results couldn't load.")).toBeTruthy()
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy()
  })

  it("use configured partial-results labels when given", () => {
    renderPartialResults({
      ...v6Labels.search,
      partialResults: "Einige Treffer fehlen.",
      retryPartial: "Erneut versuchen",
    })

    expect(screen.getByText("Einige Treffer fehlen.")).toBeTruthy()
    expect(screen.getByRole("button", { name: "Erneut versuchen" })).toBeTruthy()
  })
})
