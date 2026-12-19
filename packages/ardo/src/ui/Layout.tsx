import { type ReactNode, use, useEffect, useRef } from "react"
import type { ArdoConfig } from "../config/types"
import { ArdoHead, ArdoScripts } from "../runtime/document"
import { type ArdoDocument, ArdoDocumentContext } from "../runtime/document-context"
import { ArdoContext, useArdoLabels } from "../runtime/hooks"
import { type ArdoTextDirection, resolveTextDirection } from "../shared/text-direction"
import { ARDO_FAVICON_DATA_URL } from "./favicon"
import { InlineScript } from "./inline-script"
import {
  ArdoLayoutScrollModeContext,
  ArdoLayoutVariantContext,
  ArdoMobileSidebarContext,
} from "./layout-context"
import * as styles from "./Layout.css"
import { ARDO_MAIN_ELEMENT_ID } from "./layout-ids"
import {
  ARDO_MAIN_SCROLLER_CLASS,
  forwardMainScrollKeys,
  MAIN_SCROLL_RESTORATION_SCRIPT,
} from "./main-scroll"
import { type ArdoThemePreference, getArdoThemeBootstrapScript } from "./theme-mode"

// =============================================================================
// RootLayout Component (html/head/body shell)
// =============================================================================

export type ArdoRootLayoutProps = {
  children: ReactNode
  /** HTML class for inherited site tokens, including UI portaled outside the app root. */
  className?: string
  /**
   * Favicon URL, usually an imported asset. Defaults to the `icon` passed to
   * `ArdoRoot`, then to the generated owl icons. Its response supplies the MIME type.
   */
  icon?: string
  /** 180×180 PNG for iOS home screens. Defaults to `ArdoRoot`'s, then to the generated one. */
  appleTouchIcon?: string
  /**
   * Base URL for generated icon files.
   * Set to `false` to render only the inline fallback favicon link.
   */
  iconBasePath?: false | string
  /** Language attribute for `<html>` (default: from config or "en") */
  lang?: string
  /**
   * Direction attribute for `<html>`. Defaults to the locale's configured `dir`, then to the
   * direction `Intl.Locale` reports for the language, so `ar` and `he` render right-to-left.
   */
  dir?: ArdoTextDirection
  /**
   * Theme policy applied before first paint.
   *
   * - `"auto"` keeps the user-selectable mode: stored `ardo-theme` first,
   *   then system preference. This is the default.
   * - `"light"` / `"dark"` force one mode and clear stale stored preferences.
   * - `"system"` always follows `prefers-color-scheme` and clears stale stored
   *   preferences.
   */
  colorScheme?: ArdoThemePreference
}

export type ArdoScrollMode = "document" | "viewport"

/**
 * Default HTML shell for Ardo sites. Ardo renders it on the server only; the
 * page inside it hydrates. Export a `Layout` from root.tsx to customize it.
 *
 * @example With a favicon
 * ```tsx
 * // app/root.tsx
 * import type { ReactNode } from "ardo/react"
 * import { ArdoRootLayout } from "ardo/ui"
 * import icon from "./assets/icon.svg"
 *
 * export function Layout({ children }: { children: ReactNode }) {
 *   return <ArdoRootLayout icon={icon}>{children}</ArdoRootLayout>
 * }
 * ```
 */
export function ArdoRootLayout({
  children,
  className,
  icon: iconProp,
  appleTouchIcon: appleTouchIconProp,
  iconBasePath,
  lang,
  dir,
  colorScheme = "auto",
}: ArdoRootLayoutProps) {
  // Use optional context (RootLayout renders before ArdoProvider is available)
  const context = use(ArdoContext)
  const document = use(ArdoDocumentContext)
  const resolvedLang = lang ?? document?.lang ?? context?.config.lang ?? "en"
  const resolvedDir = resolveRootDirection({ dir, lang, resolvedLang, document, context })
  const resolvedIconBase = iconBasePath ?? document?.iconBasePath ?? "/"
  const iconBaseUrl =
    resolvedIconBase === false ? undefined : normalizeIconBasePath(resolvedIconBase)
  const icon = iconProp ?? document?.icon
  const appleTouchIcon =
    appleTouchIconProp ??
    document?.appleTouchIcon ??
    (iconBaseUrl == null ? undefined : `${iconBaseUrl}apple-touch-icon.png`)

  return (
    <html lang={resolvedLang} dir={resolvedDir} className={className} suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <InlineScript code={getArdoThemeBootstrapScript(colorScheme)} />
        {icon !== undefined ? (
          // A site icon replaces the owl; the generated favicon.ico stays for old clients.
          <link rel="icon" href={icon} />
        ) : iconBaseUrl == null ? (
          <link rel="icon" type="image/svg+xml" href={ARDO_FAVICON_DATA_URL} />
        ) : (
          <>
            <link rel="icon" href={`${iconBaseUrl}favicon.ico`} sizes="32x32" />
            <link rel="icon" href={`${iconBaseUrl}icon.svg`} type="image/svg+xml" />
          </>
        )}
        {appleTouchIcon !== undefined && <link rel="apple-touch-icon" href={appleTouchIcon} />}
        <ArdoHead />
      </head>
      <body suppressHydrationWarning>
        {children}
        {/* Runs once main is parsed, so a restored position is in place before the first paint. */}
        <InlineScript code={MAIN_SCROLL_RESTORATION_SCRIPT} />
        <ArdoScripts />
      </body>
    </html>
  )
}

/** The renderer's direction belongs to its language; an explicit `lang` brings its own. */
function resolveRootDirection({
  dir,
  lang,
  resolvedLang,
  document,
  context,
}: Pick<ArdoRootLayoutProps, "dir" | "lang"> & {
  resolvedLang: string
  document: ArdoDocument | null
  context: { config: Pick<ArdoConfig, "i18n"> } | null
}): ArdoTextDirection {
  if (dir != null) return dir
  if (lang == null && document?.dir != null) return document.dir
  return resolveTextDirection(resolvedLang, context?.config.i18n)
}

function normalizeIconBasePath(basePath: string): string {
  if (basePath === "") {
    return "/"
  }

  return `${basePath.endsWith("/") ? basePath.slice(0, -1) : basePath}/`
}

// =============================================================================
// Layout Component
// =============================================================================

export type ArdoLayoutProps = {
  /** Header content */
  header?: ReactNode
  /** Sidebar content */
  sidebar?: ReactNode
  /** Footer content. It follows `<main>` in the same scroll area, so a `<footer>` stays a landmark. */
  footer?: ReactNode
  /** Main content */
  children: ReactNode
  /**
   * Floating chrome after the content, such as `<ArdoBackToTop />`. It renders as a direct child
   * of the layout frame, after the scroller that holds `<main>` and the footer: it stays out of
   * both landmarks, comes last in the tab order, and the page rail leaves room for it.
   */
  backToTop?: ReactNode
  /** Render a plain main element with document scrolling for bare routes. */
  bare?: boolean
  /** Use document scrolling at every width. The default viewport mode does so below 64rem. */
  scrollMode?: ArdoScrollMode
  /** Use a viewport-wide shell (default). Set false for a centered page-width shell. */
  fullWidth?: boolean
  /** Render the built-in skip link. Disable when the host owns navigation chrome. */
  showSkipLink?: boolean
  /** Additional CSS classes */
  className?: string
}

/**
 * Positions the supplied header, sidebar, content, and footer. Use `ArdoRoot`
 * slots to customize a documentation layout with generated sidebar sections,
 * page titles, outlines, and previous and next links.
 */
export function ArdoLayout({
  header,
  sidebar,
  footer,
  children,
  backToTop,
  className,
  bare = false,
  scrollMode = "viewport",
  fullWidth = true,
  showSkipLink = true,
}: ArdoLayoutProps) {
  const labels = useArdoLabels()
  const hasHeader = header != null && header !== false
  const isDocumentScroll = scrollMode === "document"
  const scrollerRef = useRef<HTMLDivElement>(null)
  const scrollsMain = !bare && !isDocumentScroll
  useEffect(() => {
    const scroller = scrollerRef.current
    if (!scrollsMain || scroller == null) return
    return forwardMainScrollKeys(scroller)
  }, [scrollsMain])
  const containerClass = bare
    ? hasHeader
      ? styles.withHeader
      : undefined
    : [
        styles.layoutContainer,
        hasHeader && styles.withHeader,
        isDocumentScroll && styles.documentScrollContainer,
      ]
        .filter(Boolean)
        .join(" ")
  const layoutClass = [
    styles.layout,
    bare && styles.home,
    className,
    styles.pageFrame,
    isDocumentScroll && styles.documentScroll,
  ]
    .filter(Boolean)
    .join(" ")
  const main = (
    <main
      id={ARDO_MAIN_ELEMENT_ID}
      // Not a tab stop, but a valid focus target for the skip link and for banner dismissal.
      tabIndex={-1}
      className={[styles.readingSize, styles.mainTarget, !bare && styles.main]
        .filter(Boolean)
        .join(" ")}
    >
      {children}
    </main>
  )
  return (
    <ArdoLayoutVariantContext value={bare ? "bare" : "doc"}>
      <div className={layoutClass} data-ardo-frame={fullWidth ? "viewport" : "page"}>
        {showSkipLink && (
          <a href={`#${ARDO_MAIN_ELEMENT_ID}`} className={styles.skipLink}>
            {labels.layout.skipToContent}
          </a>
        )}
        <ArdoMobileSidebarContext value={bare ? undefined : sidebar}>
          {header}
        </ArdoMobileSidebarContext>
        <div className={containerClass}>
          {sidebar}
          {bare ? (
            <>
              {main}
              {footer}
            </>
          ) : (
            // The footer is a landmark of its own, so it follows <main> instead of sitting in it.
            // Both share this scroller, which the viewport shell scrolls in place of the document.
            <div
              ref={scrollerRef}
              className={[
                ARDO_MAIN_SCROLLER_CLASS,
                styles.scroller,
                isDocumentScroll && styles.documentScrollScroller,
              ]
                .filter(Boolean)
                .join(" ")}
            >
              {main}
              {footer}
            </div>
          )}
        </div>
        <ArdoLayoutScrollModeContext value={scrollMode}>{backToTop}</ArdoLayoutScrollModeContext>
      </div>
    </ArdoLayoutVariantContext>
  )
}
