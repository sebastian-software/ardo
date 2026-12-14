import { createContext, type ReactNode, use, useMemo } from "react"

import type { ArdoConfig, PageData, PageFrontmatter, SidebarItem, TOCItem } from "../config/types"
import type { ArdoLogo } from "../ui/HeaderLogo"
import type { ArdoLabels } from "../ui/labels"

import { defaultArdoLabels } from "../ui/labels"
import { useArdoPage } from "./page-context"

type ArdoContextValue = {
  config: ArdoConfig
  sidebar: SidebarItem[]
  sidebarSection?: Pick<SidebarItem, "text" | "link">
  currentPage?: PageData
}

const ArdoContext = createContext<ArdoContextValue | null>(null)

/** The site config, the sidebar, and the current page together. Throws outside `ArdoProvider`. */
export function useArdoContext(): ArdoContextValue {
  const context = use(ArdoContext)
  if (!context) {
    throw new Error("useArdoContext must be used within an ArdoProvider")
  }
  return context
}

/**
 * The site config from `ardo.config.ts`. Ardo's entries provide it to the whole
 * page tree, and `ArdoRoot` provides it again together with the sidebar.
 */
export function useArdoConfig(): ArdoConfig {
  const context = use(ArdoContext)
  const siteConfig = use(ArdoConfigContext)
  const config = context?.config ?? siteConfig
  if (config == null) {
    throw new Error("useArdoConfig must be used within Ardo's app or an ArdoProvider")
  }
  return config
}

/** The sidebar items of the current section. */
export function useArdoSidebar(): SidebarItem[] {
  const { sidebar } = useArdoContext()
  return sidebar
}

/**
 * Title, frontmatter, outline, and source path of the current Markdown or MDX page. `undefined`
 * outside page content. Works without `ArdoProvider`, so a custom shell can render Markdown.
 */
export function useArdoPageData(): PageData | undefined {
  const page = use(ArdoPageDataContext)
  const context = use(ArdoContext)
  return page ?? context?.currentPage
}

/** The outline of the current page, or an empty list. */
export function useArdoTOC(): TOCItem[] {
  return useArdoPageData()?.toc ?? []
}

/** The current Markdown page, independent of `ArdoProvider`. */
const ArdoPageDataContext = createContext<PageData | undefined>(undefined)

type ArdoProviderProps = ArdoContextValue & {
  children: ReactNode
}

/**
 * Provides the site config, the sidebar, and the current page to Ardo's hooks. `ArdoRoot`
 * renders it; render it yourself only in tests and isolated previews.
 */
export function ArdoProvider({
  config,
  sidebar,
  sidebarSection,
  currentPage,
  children,
}: ArdoProviderProps) {
  const contextValue = useMemo(
    () => ({ config, sidebar, sidebarSection, currentPage }),
    [config, currentPage, sidebar, sidebarSection]
  )
  return <ArdoContext value={contextValue}>{children}</ArdoContext>
}

export { ArdoContext }

// =============================================================================
// ArdoConfig — the site config, provided by Ardo's entries
// =============================================================================

const ArdoConfigContext = createContext<ArdoConfig | null>(null)

type ArdoConfigProviderProps = {
  config: ArdoConfig
  children: ReactNode
}

/**
 * Provides the site config to the page tree. Ardo's client and server entries
 * render it around the root component; tests and previews can do the same.
 */
export function ArdoConfigProvider({ config, children }: ArdoConfigProviderProps) {
  return <ArdoConfigContext value={config}>{children}</ArdoConfigContext>
}

export { ArdoConfigContext }

// =============================================================================
// ArdoPageDataProvider — injects page-level data (frontmatter, toc) into context
// Used by the Vite transform to wrap MDX default exports.
// =============================================================================

type ArdoPageDataProviderProps = {
  frontmatter: PageData["frontmatter"]
  markdownPath?: string
  images?: PageData["images"]
  toc: TOCItem[]
  children: ReactNode
}

/**
 * Provides a Markdown page's frontmatter and outline to `useArdoPageData` and `useArdoTOC`. Ardo
 * wraps every compiled Markdown and MDX page in it.
 */
export function ArdoPageDataProvider({
  frontmatter,
  markdownPath,
  images,
  toc,
  children,
}: ArdoPageDataProviderProps) {
  const parent = use(ArdoContext)
  const { source } = useArdoPage()
  const pageData: PageData = useMemo(
    () => ({
      title: typeof frontmatter.title === "string" ? frontmatter.title : "",
      frontmatter,
      toc,
      content: "",
      filePath: source?.relativePath ?? "",
      relativePath: source?.relativePath ?? "",
      sourcePath: source?.sourcePath,
      lastUpdated: source?.lastUpdated,
      markdownPath,
      ...(images == null ? {} : { images }),
    }),
    [frontmatter, markdownPath, images, toc, source]
  )
  const value = useMemo(
    () => (parent ? { ...parent, currentPage: pageData } : null),
    [parent, pageData]
  )

  const content = <ArdoPageDataContext value={pageData}>{children}</ArdoPageDataContext>
  if (!value) return content
  return <ArdoContext value={value}>{content}</ArdoContext>
}

// =============================================================================
// ArdoSiteConfig — cross-cutting content settings (editLink, lastUpdated, TOC)
// =============================================================================

export type ArdoEditLinkPage = {
  /** Original file path relative to the project root, with forward slashes. */
  relativePath: string
  /** Route path without the site's base, as returned by `useArdoPath()`. */
  path: string
  /** Active route locale, or the site's language outside a localized site. */
  locale: string
  frontmatter: Readonly<PageFrontmatter>
}

export type ArdoEditLink = {
  /** A string with a route-relative `:path`, or a function that returns the complete URL. */
  pattern: string | ((page: ArdoEditLinkPage) => string | undefined)
  text?: string
}

export type ArdoSiteConfig = {
  editLink?: ArdoEditLink
  labels?: ArdoLabels
  /** Header and mobile menu logo. */
  logo?: ArdoLogo
  lastUpdated?: { enabled?: boolean; text?: string; formatOptions?: Intl.DateTimeFormatOptions }
  /** Copy page and View as Markdown on Markdown pages; false hides them. Default: true. */
  pageActions?: boolean
  tocLabel?: string
}

const ArdoSiteConfigContext = createContext<ArdoSiteConfig>({})

/** The `editLink`, `lastUpdated`, `labels`, `logo`, and `tocLabel` settings passed to `ArdoRoot`. */
export function useArdoSiteConfig(): ArdoSiteConfig {
  return use(ArdoSiteConfigContext)
}

/** The labels and aria text of Ardo's UI, with the overrides passed to `ArdoRoot`. */
export function useArdoLabels(): ArdoLabels {
  return useArdoSiteConfig().labels ?? defaultArdoLabels
}

type ArdoSiteConfigProviderProps = {
  value: ArdoSiteConfig
  children: ReactNode
}

/**
 * Provides the `editLink`, `lastUpdated`, `labels`, `logo`, and `tocLabel` settings. `ArdoRoot` renders
 * it from its props.
 */
export function ArdoSiteConfigProvider({ value, children }: ArdoSiteConfigProviderProps) {
  return <ArdoSiteConfigContext value={value}>{children}</ArdoSiteConfigContext>
}
