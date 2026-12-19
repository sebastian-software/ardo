import { defaultSearchLabels } from "./default-search-labels"

export type ArdoContainerLabels = {
  tip: string
  warning: string
  danger: string
  info: string
  note: string
}

/** How much of each side of a compare slider shows, for its spoken value. */
export type ArdoCompareSliderShare = {
  first: string
  firstPercent: number
  second: string
  secondPercent: number
}

export type ArdoLabels = {
  page: {
    edit: string
    lastUpdated: string
    next: string
    previous: string
    navigation: string
    label: string
    /** Copies the page's Markdown to the clipboard. */
    copyMarkdown: string
    /** Link to the page's Markdown file. */
    viewMarkdown: string
    /** Shown when the page's Markdown cannot be copied. */
    copyMarkdownFailed: string
    /** Accessible name of the link to a heading. */
    sectionLink?: (heading: string) => string
  }

  publication: {
    authors: string
    tags: string
    subscribeVia: string
    or: string
    updated: string
    noPosts: string
    recentPosts: string
    allPosts: string
  }
  breadcrumb: {
    label: string
  }
  container: ArdoContainerLabels
  banner: {
    /** Accessible name of the close button on a dismissible page banner. */
    dismiss: string
  }
  compareSlider: {
    /**
     * Accessible name of the slider, from the comparison's label and the names of the two sides,
     * such as "Class diagram: Ferrigura left of the divider, Mermaid right of it".
     */
    name: (label: string, first: string, second: string) => string
    /** Spoken value of the slider: how much of each side shows, in percent. */
    value: (shown: ArdoCompareSliderShare) => string
  }
  fileTree: {
    /** Accessible name of the file tree list. */
    label: string
    /** Screen-reader name of the folder icon. */
    folder: string
    /** Screen-reader name of the file icon. */
    file: string
  }
  copyButton: {
    copy: string
    copied: string
    copyCode: string
    copyFailed: string
    manualCode: string
  }
  codeGroup: {
    /** Tab name for a code block without a label, title, or language; `index` starts at 1. */
    tab: (index: number) => string
  }
  errorPage: {
    /** Eyebrow above the heading, with the HTTP status when there is one. */
    status: (status: number | undefined) => string
    /** Browser tab title for a missing page. */
    notFoundDocumentTitle?: string
    notFoundTitle: string
    notFoundDescription: string
    errorTitle: string
    errorDescription: string
    /** Link to the locale's home page. */
    home: string
    reload: string
    /** Summary of the collapsible error details. */
    details: string
  }
  features: {
    /** Default text of a feature card's link. */
    learnMore: string
    /** Accessible name of the default link, so repeated links stay distinct. */
    learnMoreAbout: (title: string) => string
  }
  footer: {
    builtOn: string
    builtWithArdo: string
    sponsoredBy: string
  }
  header: {
    toggleMenu: string
    /** Accessible name of the header's `ArdoNav`. */
    navigation: string
  }
  layout: {
    skipToContent: string
    /** Accessible name of the floating button that returns to the top of the page. */
    backToTop?: string
  }
  mobilePanel: {
    closeMenu: string
    home: string
    navigationMenu: string
    titledNavigationMenu: (title: string) => string
  }
  search: {
    sectionLabel: (section: string) => string
    clear: string
    closeOverlay: string
    close: string
    escapeClear: string
    escapeCloseSearch: string
    label: string
    loading: string
    loadError: string
    navigate: string
    noResults: (query: string) => string
    /**
     * Shown with results from titles and headings when the full text failed to load.
     * Defaults to the English text when omitted.
     */
    partialResults?: string
    placeholder: string
    resultCount: (count: number) => string
    shownResultCount: (shown: number, total: number) => string
    results: string
    retry: string
    /** Loads the full text again after it failed. Defaults to the English text when omitted. */
    retryPartial?: string
    select: string
    showMore: string
    tryAnotherQuery: string
  }
  sidebar: {
    collapse: string
    expand: string
    sections: string
    mainNavigation: string
  }
  siteControls: {
    appearance: string
    language: string
    links: string
    version: string
    /** Notice above content when a page has no translation in the current locale. */
    untranslatedPage?: string
    /** Banner text on a version other than the latest. */
    olderVersion: (version: string) => string
    /** Banner link to the latest version. */
    latestVersion: (version: string) => string
  }
  theme: {
    toggle: string
    light: string
    dark: string
    system: string
    fixed: (mode: "light" | "dark" | "system") => string
  }
  toc: {
    label: string
    navLabel: string
  }
}

/** Partial overrides for each label group; missing entries keep the English defaults. */
export type ArdoLabelsInput = { [Group in keyof ArdoLabels]?: Partial<ArdoLabels[Group]> }

export const defaultSectionLink = (heading: string) => `Link to section: ${heading}`
export const defaultBackToTop = "Back to top"

export const defaultArdoLabels: ArdoLabels = {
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
    sectionLink: defaultSectionLink,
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
    backToTop: defaultBackToTop,
  },
  mobilePanel: {
    closeMenu: "Close menu",
    home: "Home",
    navigationMenu: "Navigation menu",
    titledNavigationMenu: (title) => `${title} navigation menu`,
  },
  search: defaultSearchLabels,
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

export function resolveArdoLabels(input: ArdoLabelsInput | undefined): ArdoLabels {
  if (input == null) return defaultArdoLabels
  return {
    page: { ...defaultArdoLabels.page, ...input.page },
    publication: { ...defaultArdoLabels.publication, ...input.publication },
    breadcrumb: { ...defaultArdoLabels.breadcrumb, ...input.breadcrumb },
    container: { ...defaultArdoLabels.container, ...input.container },
    banner: { ...defaultArdoLabels.banner, ...input.banner },
    compareSlider: { ...defaultArdoLabels.compareSlider, ...input.compareSlider },
    fileTree: { ...defaultArdoLabels.fileTree, ...input.fileTree },
    copyButton: { ...defaultArdoLabels.copyButton, ...input.copyButton },
    codeGroup: { ...defaultArdoLabels.codeGroup, ...input.codeGroup },
    errorPage: { ...defaultArdoLabels.errorPage, ...input.errorPage },
    features: { ...defaultArdoLabels.features, ...input.features },
    footer: { ...defaultArdoLabels.footer, ...input.footer },
    header: { ...defaultArdoLabels.header, ...input.header },
    layout: { ...defaultArdoLabels.layout, ...input.layout },
    mobilePanel: { ...defaultArdoLabels.mobilePanel, ...input.mobilePanel },
    search: { ...defaultArdoLabels.search, ...input.search },
    sidebar: { ...defaultArdoLabels.sidebar, ...input.sidebar },
    siteControls: { ...defaultArdoLabels.siteControls, ...input.siteControls },
    theme: { ...defaultArdoLabels.theme, ...input.theme },
    toc: { ...defaultArdoLabels.toc, ...input.toc },
  }
}
