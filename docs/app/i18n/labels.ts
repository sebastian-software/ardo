import { t, plural } from "@palamedes/core/macro"
import type { ArdoLabels } from "ardo/ui"

export function translatedLabels(): ArdoLabels {
  return {
    publication: {
      authors: t`Authors`,
      tags: t`Tags`,
      subscribeVia: t`Subscribe via`,
      or: t`or`,
      updated: t`Updated`,
      noPosts: t`No posts yet.`,
      recentPosts: t`Latest articles`,
      allPosts: t`All articles`,
    },
    page: {
      edit: t`Edit this page`,
      lastUpdated: t`Last updated`,
      next: t`Next`,
      previous: t`Previous`,
      navigation: t`Page navigation`,
      label: t`Page`,
      copyMarkdown: t`Copy page`,
      viewMarkdown: t`View as Markdown`,
      copyMarkdownFailed: t`Copying failed. Open the Markdown version instead.`,
      sectionLink: (heading) => t`Link to section: ${heading}`,
    },
    breadcrumb: {
      label: t`Breadcrumb`,
    },
    container: {
      tip: t`TIP`,
      warning: t`WARNING`,
      danger: t`DANGER`,
      info: t`INFO`,
      note: t`NOTE`,
    },
    banner: {
      dismiss: t`Dismiss banner`,
    },
    compareSlider: {
      name: (label, first, second) =>
        t`${label}: ${first} left of the divider, ${second} right of it`,
      value: ({ first, firstPercent, second, secondPercent }) =>
        t`${first} ${firstPercent}%, ${second} ${secondPercent}%`,
    },
    fileTree: {
      label: t`File tree`,
      folder: t`Folder`,
      file: t`File`,
    },
    copyButton: {
      copy: t`Copy`,
      copied: t`Copied!`,
      copyCode: t`Copy code`,
      copyFailed: t`Copying failed. Copy the selected code below manually.`,
      manualCode: t`Code to copy manually`,
    },
    codeGroup: {
      tab: (index) => t`Tab ${index}`,
    },
    errorPage: {
      status: (status) => (status == null ? t`Error` : t`Error ${status}`),
      notFoundDocumentTitle: t`Page not found`,
      notFoundTitle: t`This page wandered off`,
      notFoundDescription: t`The page you were looking for has moved, been renamed, or never existed. The owl is on the case.`,
      errorTitle: t`Something went wrong`,
      errorDescription: t`An unexpected error happened while loading this page. Try again, or head back to safer ground.`,
      home: t`Back to home`,
      reload: t`Reload`,
      details: t`Technical details`,
    },
    features: {
      learnMore: t`Learn more`,
      learnMoreAbout: (title) => t`Learn more about ${title}`,
    },
    footer: {
      builtOn: t`Built on`,
      builtWithArdo: t`Built with Ardo`,
      sponsoredBy: t`Sponsored by`,
    },
    header: {
      toggleMenu: t`Toggle menu`,
      navigation: t`Site navigation`,
    },
    layout: {
      skipToContent: t`Skip to content`,
      backToTop: t`Back to top`,
    },
    mobilePanel: {
      closeMenu: t`Close menu`,
      home: t`Home`,
      navigationMenu: t`Navigation menu`,
      titledNavigationMenu: (title) => t`${title} navigation menu`,
    },
    search: {
      sectionLabel: (section) =>
        section
          .split(" > ")
          .map((part) =>
            part === "Guide"
              ? t`Guide`
              : part === "Api Reference"
                ? t`API reference`
                : part === "Releases"
                  ? t`Releases`
                  : part
          )
          .join(" > "),
      clear: t`Clear search`,
      closeOverlay: t`Close search`,
      close: t`to close results`,
      escapeClear: t`to clear the query`,
      escapeCloseSearch: t`to close search`,
      label: t`Search`,
      loading: t`Searching…`,
      loadError: t`Search could not load. Reload the page to try again.`,
      navigate: t`to navigate`,
      noResults: (query) => t`No results found for "${query}"`,
      partialResults: t`Some results couldn't load.`,
      placeholder: t`Search...`,
      resultCount: (count) => plural(count, { one: "# result", other: "# results" }),
      shownResultCount: (shown, total) => t`${shown} of ${total} results`,
      results: t`Search results`,
      retry: t`Reload search`,
      retryPartial: t`Try again`,
      select: t`to select`,
      showMore: t`Show more results`,
      tryAnotherQuery: t`Try a different spelling or fewer words.`,
    },
    sidebar: {
      collapse: t`Collapse`,
      expand: t`Expand`,
      sections: t`Documentation sections`,
      mainNavigation: t`Docs navigation`,
    },
    siteControls: {
      appearance: t`Appearance`,
      language: t`Language`,
      links: t`Links`,
      version: t`Version`,
      untranslatedPage: t`This page has not been translated yet.`,
      olderVersion: (version) => t`You are reading the documentation for ${version}.`,
      latestVersion: (version) => t`Go to the latest version (${version})`,
    },
    theme: {
      toggle: t`Toggle theme`,
      light: t`Switch to light theme`,
      dark: t`Switch to dark theme`,
      system: t`Switch to system theme`,
      fixed: (mode) =>
        mode === "light"
          ? t`Theme fixed to light`
          : mode === "dark"
            ? t`Theme fixed to dark`
            : t`Theme fixed to system`,
    },
    toc: {
      label: t`On this page`,
      navLabel: t`Table of contents`,
    },
  }
}
