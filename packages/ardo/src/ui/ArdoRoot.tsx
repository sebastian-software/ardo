import {
  Children,
  Fragment,
  isValidElement,
  type ReactElement,
  type ReactNode,
  use,
  useMemo,
} from "react"
import type { ArdoConfig } from "../config/types"

import { ArdoMDXComponentsContext, type ArdoMDXComponents } from "../mdx/components-context"
import {
  ArdoConfigContext,
  type ArdoEditLink,
  ArdoProvider,
  type ArdoSiteConfig,
  ArdoSiteConfigProvider,
} from "../runtime/hooks"
import { ArdoDocumentIconsContext } from "../runtime/document-context"
import { ArdoOutlet } from "../runtime/page"
import { useArdoPage, useArdoPath } from "../runtime/page-context"
import { ArdoBackToTop } from "./BackToTop"
import { ArdoFooter } from "./Footer"
import { createGeneratedSidebarSections } from "./generated-sections"
import { ArdoGeneratedSidebarRecorderContext } from "./generated-sidebar-data"
import { ArdoHeader, type ArdoHeaderProps } from "./Header"
import type { ArdoLogo } from "./HeaderLogo"
import { type ArdoLabelsInput, resolveArdoLabels } from "./labels"
import { ArdoLayout, type ArdoScrollMode } from "./Layout"
import { ArdoRootContext } from "./layout-context"
import { ArdoSidebar, isArdoSidebarElement, resolveArdoSidebarNavigation } from "./Sidebar"
import { warnForeignSidebar, warnSidebarLikeChild } from "./sidebar-warnings"
import { ArdoTheme } from "./Theme"
import type { ArdoThemeProps } from "./theme/theme-css"

// =============================================================================
// ArdoRoot Component
// =============================================================================

export type ArdoRootProps = {
  /**
   * The site config. Ardo's entries provide it from `ardo.config.ts`, so a
   * root component can leave it out; pass it in tests and previews.
   */
  config?: ArdoConfig
  /** Add to or override the default Markdown component set, including its wrapper. */
  components?: ArdoMDXComponents
  /** Hues, saturation, callout hues, fonts, and design tokens; see {@link ArdoTheme}. */
  theme?: ArdoThemeProps
  /**
   * Header and mobile menu logo. Import the file, `import logo from "./assets/logo.svg"`,
   * so Vite fingerprints it; `{ light, dark }` switches with the color scheme.
   */
  logo?: ArdoLogo
  /**
   * Favicon, usually an imported SVG or PNG. Without it, Ardo links its
   * generated owl icons.
   */
  icon?: string
  /** 180×180 PNG for iOS home screens. Defaults to the generated owl icon. */
  appleTouchIcon?: string
  /** Edit link configuration (applied site-wide via ArdoSiteConfig) */
  editLink?: ArdoEditLink
  /** Last updated configuration (applied site-wide via ArdoSiteConfig) */
  lastUpdated?: { enabled?: boolean; text?: string; formatOptions?: Intl.DateTimeFormatOptions }
  /**
   * "Copy page" and "View as Markdown" in Markdown page headings. `false` hides them on every
   * page; a page can still hide them with `pageActions: false` in its frontmatter.
   */
  pageActions?: boolean
  /** UI chrome labels and aria text, merged with English defaults. */
  labels?: ArdoLabelsInput
  /** TOC label (applied site-wide via ArdoSiteConfig) */
  tocLabel?: string
  /** Additional CSS classes for the layout */
  className?: string
  /** Use document scrolling at every width. The default viewport mode does so below 64rem. */
  scrollMode?: ArdoScrollMode
  /** Use a viewport-wide shell (default). A route's handle.fullWidth takes precedence. */
  fullWidth?: boolean
  /**
   * Site header in place of an `ArdoHeader` child: your own component, or
   * `false` for no header. Children can only name Ardo's own header.
   */
  header?: false | ReactNode
  /**
   * Site footer in place of an `ArdoFooter` child: your own component, or
   * `false` for no footer. Without either, Ardo renders its default footer.
   */
  footer?: false | ReactNode
  /**
   * Sidebar in place of an `ArdoSidebar` child, or `false` for no sidebar.
   * Without either, Ardo renders one section per top-level route folder.
   */
  sidebar?: false | ReactNode
  /**
   * The floating back-to-top button, shown once the reader has scrolled past one viewport height.
   * Pass your own element, such as `<ArdoBackToTop label="Top" />`, or `false` for none.
   * An `ArdoBackToTop` child fills the same slot.
   */
  backToTop?: false | ReactNode
  /**
   * Replace the current page with custom content. Pass `null` to leave the page slot empty.
   * To wrap the page, include `ArdoOutlet` in the custom content.
   */
  content?: ReactNode
  /** Ardo chrome and extra elements. An explicit `ArdoOutlet` sets the page's position. */
  children?: ReactNode
}

/**
 * Home pages default to the bare layout. The route handle and frontmatter
 * can opt into the documentation layout. Missing pages keep site chrome
 * without a documentation sidebar.
 */
function usePageLayout(pathname: string, fullWidth: boolean) {
  const { handle, frontmatter, error } = useArdoPage()
  const layout = handle?.layout ?? frontmatter?.layout
  return {
    bare:
      error != null ||
      (layout === "default" ? false : layout === "bare" || pathname === "/" || pathname === ""),
    fullWidth: handle?.fullWidth ?? fullWidth,
  }
}

function useRouteChrome(): boolean | undefined {
  return useArdoPage().handle?.chrome
}

type RootChrome = {
  backToTop: ReactNode
  content: ReactNode
  footer: ReactNode
  header: ReactNode
  sidebar: ReactNode
}

type ChromeSlot = Exclude<keyof RootChrome, "content">

/** The shell slot an `ArdoHeader`, `ArdoSidebar`, `ArdoFooter`, or `ArdoBackToTop` child fills. */
function getChromeSlot(child: ReactNode): ChromeSlot | undefined {
  if (isArdoHeaderElement(child)) return "header"
  if (isArdoSidebarElement(child)) return "sidebar"
  if (!isValidElement(child)) return undefined
  if (child.type === ArdoFooter) return "footer"
  if (child.type === ArdoBackToTop) return "backToTop"
  return undefined
}

function splitRootChildren(children: ReactNode, pageContent: ReactNode): RootChrome {
  const content: ReactNode[] = []
  const slots: Partial<Record<ChromeSlot, ReactNode>> = {}
  let outletIndex = -1

  for (const child of flattenRootChildren(children)) {
    const slot = getChromeSlot(child)
    if (slot !== undefined) {
      slots[slot] = child
    } else if (isValidElement(child) && child.type === ArdoOutlet) {
      outletIndex = outletIndex === -1 ? content.length : outletIndex
    } else {
      warnSidebarLikeChild(child)
      content.push(child)
    }
  }

  content.splice(
    Math.max(0, outletIndex),
    0,
    <Fragment key="outlet">{pageContent === undefined ? <ArdoOutlet /> : pageContent}</Fragment>
  )
  const { backToTop, footer, header, sidebar } = slots
  return { backToTop, content, footer, header, sidebar }
}

function flattenRootChildren(children: ReactNode): ReactNode[] {
  const result: ReactNode[] = []
  for (const child of Children.toArray(children)) {
    if (isValidElement<{ children?: ReactNode }>(child) && child.type === Fragment) {
      result.push(...flattenRootChildren(child.props.children))
    } else {
      result.push(child)
    }
  }
  return result
}

function isArdoHeaderElement(child: ReactNode): child is ReactElement<ArdoHeaderProps> {
  return isValidElement<ArdoHeaderProps>(child) && child.type === ArdoHeader
}

/** A `header` prop wins over an `ArdoHeader` child; `false` leaves the header out. */
function resolveHeaderSlot(header: ReactNode): ReactNode {
  return header === undefined ? <ArdoHeader /> : header
}

/** A `footer` prop wins over an `ArdoFooter` child; without either, Ardo renders its default. */
function resolveFooterSlot(footer: false | ReactNode): ReactNode {
  if (footer === false) return null
  return footer ?? <ArdoFooter />
}

/** A `backToTop` prop wins over an `ArdoBackToTop` child; without either, Ardo renders its own. */
function resolveBackToTopSlot(backToTop: false | ReactNode): ReactNode {
  if (backToTop === false) return null
  return backToTop ?? <ArdoBackToTop />
}

/** A `sidebar` prop wins over an `ArdoSidebar` child; without either, Ardo generates one. */
function resolveSidebarSlot(sidebar: false | ReactNode): ReactNode {
  if (sidebar === false) return undefined
  if (sidebar == null) return <ArdoSidebar />
  if (!isArdoSidebarElement(sidebar)) warnForeignSidebar(sidebar)
  return sidebar
}

function resolveRootConfig(config: ArdoConfig | null | undefined): ArdoConfig {
  if (config != null) return config
  throw new Error(
    "[ardo] ArdoRoot has no site config. Render it inside Ardo's app, or pass the config prop."
  )
}

/**
 * The whole site around the page: header with search, a sidebar with one
 * section per route folder, the page, and the footer. Render it in
 * `app/root.tsx`; pass `ArdoHeader`, `ArdoSidebar`, or `ArdoFooter` as
 * children to change a part.
 *
 * @example Minimal usage: header with search, a generated sidebar, and the footer
 * ```tsx
 * export default function Root() {
 *   return <ArdoRoot />
 * }
 * ```
 *
 * @example With JSX chrome
 * ```tsx
 * export default function Root() {
 *   return (
 *     <ArdoRoot>
 *       <ArdoHeader>
 *         <ArdoNav>
 *           <ArdoNavLink to="/guide">Guide</ArdoNavLink>
 *         </ArdoNav>
 *       </ArdoHeader>
 *       <ArdoSidebar>
 *         <ArdoSidebarSection id="guide" label="Guide" to="/guide">
 *           <ArdoGeneratedSidebar section="guide" />
 *         </ArdoSidebarSection>
 *       </ArdoSidebar>
 *       <ArdoFooter message="Released under the MIT License." />
 *     </ArdoRoot>
 *   )
 * }
 * ```
 */
export function ArdoRoot({
  config: configProp,
  components,
  theme,
  logo,
  icon,
  appleTouchIcon,
  editLink,
  lastUpdated,
  pageActions,
  labels,
  tocLabel,
  className,
  scrollMode = "viewport",
  fullWidth = true,
  header,
  footer,
  sidebar: sidebarProp,
  backToTop,
  content: pageContent,
  children,
}: ArdoRootProps) {
  const config = resolveRootConfig(configProp ?? use(ArdoConfigContext))
  // Server only: the HTML shell renders after the page and links these icons.
  use(ArdoDocumentIconsContext)?.({ icon, appleTouchIcon })
  const pathname = useArdoPath()
  const routeChrome = useRouteChrome()
  const chrome = useMemo(() => splitRootChildren(children, pageContent), [children, pageContent])
  const showChrome = routeChrome !== false
  const { bare: isBareLayout, fullWidth: resolvedFullWidth } = usePageLayout(pathname, fullWidth)
  const sidebar = useMemo(
    (): ReactNode =>
      withGeneratedSections(resolveSidebarSlot(sidebarProp ?? chrome.sidebar), config, pathname),
    [sidebarProp, chrome.sidebar, config, pathname]
  )
  const { items: sidebarItems, section: sidebarSection } = useSidebarNavigation(
    sidebar,
    pathname,
    isBareLayout
  )
  // Search lives in the header now. The sidebar no longer carries it.
  const resolvedSidebar = isBareLayout ? undefined : sidebar
  const resolvedHeader = showChrome ? resolveHeaderSlot(header ?? chrome.header) : null

  const siteConfig = useRootSiteConfig({
    editLink,
    labels,
    lastUpdated,
    logo,
    pageActions,
    tocLabel,
  })

  const content = (
    <>
      {theme != null && <ArdoTheme {...theme} />}
      <ArdoProvider config={config} sidebar={sidebarItems} sidebarSection={sidebarSection}>
        <ArdoLayout
          className={className}
          scrollMode={scrollMode}
          fullWidth={resolvedFullWidth}
          bare={isBareLayout}
          showSkipLink={showChrome}
          header={resolvedHeader}
          sidebar={resolvedSidebar}
          footer={showChrome ? resolveFooterSlot(footer ?? chrome.footer) : null}
          backToTop={showChrome ? resolveBackToTopSlot(backToTop ?? chrome.backToTop) : null}
        >
          <ArdoMDXComponentsContext value={components ?? {}}>
            {chrome.content}
          </ArdoMDXComponentsContext>
        </ArdoLayout>
      </ArdoProvider>
    </>
  )

  const root =
    siteConfig === undefined ? (
      content
    ) : (
      <ArdoSiteConfigProvider value={siteConfig}>{content}</ArdoSiteConfigProvider>
    )
  return import.meta.env?.DEV === true ? <ArdoRootContext value>{root}</ArdoRootContext> : root
}

/**
 * The active sidebar, for prev/next links and breadcrumbs. A bare page outside every section,
 * such as a home page, still falls back to the first section's own links, but it shows no
 * sidebar, so it doesn't read that section's generated tree, which would load with the page.
 */
function useSidebarNavigation(sidebar: ReactNode, pathname: string, bare: boolean) {
  // Server only: the generated sidebars these come from load before hydration.
  const record = use(ArdoGeneratedSidebarRecorderContext)
  return useMemo(
    () => resolveArdoSidebarNavigation(sidebar, pathname, { record, generatedOnFallback: !bare }),
    [sidebar, pathname, record, bare]
  )
}

type RootSiteConfigInput = Pick<
  ArdoRootProps,
  "editLink" | "labels" | "lastUpdated" | "logo" | "pageActions" | "tocLabel"
>

/** The site config `ArdoRoot` provides, or `undefined` when none of its props set one. */
function useRootSiteConfig({
  editLink,
  labels,
  lastUpdated,
  logo,
  pageActions,
  tocLabel,
}: RootSiteConfigInput): ArdoSiteConfig | undefined {
  const siteConfig = useMemo<ArdoSiteConfig>(
    () => ({
      editLink,
      labels: resolveArdoLabels(labels),
      lastUpdated,
      logo,
      pageActions,
      tocLabel,
    }),
    [editLink, labels, lastUpdated, logo, pageActions, tocLabel]
  )
  const hasSiteConfig =
    editLink !== undefined ||
    labels !== undefined ||
    lastUpdated !== undefined ||
    logo !== undefined ||
    pageActions !== undefined ||
    (tocLabel ?? "") !== ""
  return hasSiteConfig ? siteConfig : undefined
}

/**
 * `<ArdoSidebar />` without children gets one section per top-level route
 * folder. A sidebar with explicit children is left exactly as written.
 */
function withGeneratedSections(
  sidebar: ReactNode,
  config: ArdoConfig,
  pathname: string
): ReactNode {
  if (!isArdoSidebarElement(sidebar) || sidebar.props.children != null) {
    return sidebar
  }

  return (
    <ArdoSidebar {...sidebar.props}>{createGeneratedSidebarSections(config, pathname)}</ArdoSidebar>
  )
}
