import type { ReactNode } from "react"

import { useArdoLabels, useArdoPageData, useArdoSiteConfig } from "../runtime/hooks"
import { useArdoLocale } from "../runtime/locale"
import { useArdoPage } from "../runtime/page-context"
import { ChromeIcon } from "./chrome-icons"
import { ArdoContent, type ArdoContentProps } from "./Content"
import * as styles from "./DocPage.css"
import { ArdoLayout } from "./Layout"
import { resolveEditLink, resolveLastUpdated } from "./page-meta"
import { ArdoTOC } from "./Toc"

// =============================================================================
// DocPage Component (includes Layout - for backwards compatibility)
// =============================================================================

export type ArdoDocPageProps = ArdoDocContentProps

/**
 * A documentation page with Ardo's layout around it: header, sidebar, article,
 * outline, and footer. `ArdoRoot` renders the same for every page; use this
 * only in a custom root.
 *
 * @example
 * ```tsx
 * <ArdoDocPage>
 *   <ArdoOutlet />
 * </ArdoDocPage>
 * ```
 */
export function ArdoDocPage(props: ArdoDocPageProps) {
  return (
    <ArdoLayout>
      <ArdoDocContent {...props} />
    </ArdoLayout>
  )
}

// =============================================================================
// DocContent Component (without Layout - for use with _layout.tsx)
// =============================================================================

export type ArdoDocContentProps = Omit<ArdoContentProps, "metaPlacement"> & {
  /** TOC label (forwarded to TOC). */
  tocLabel?: string
  /** Outline source. DOM mode includes component-rendered headings after hydration. */
  tocSource?: "metadata" | "dom"
  /** Replace the right-hand page rail; false omits it. Undefined keeps the default. */
  rail?: ReactNode
  /** Bound the article and rail to a reading column (default) or the wider page container. */
  contentWidth?: "reading" | "page"
}

/**
 * The article, outline, and page actions of a documentation page, without the
 * surrounding layout. Use it inside `ArdoLayout` in a custom root.
 *
 * @example
 * ```tsx
 * <ArdoLayout header={<ArdoHeader />} sidebar={<ArdoSidebar />}>
 *   <ArdoDocContent>
 *     <ArdoOutlet />
 *   </ArdoDocContent>
 * </ArdoLayout>
 * ```
 */
export function ArdoDocContent({
  children,
  editLink,
  lastUpdated,
  pageActions,
  tocLabel,
  tocSource,
  header,
  footer,
  outline,
  rail,
  contentWidth,
}: ArdoDocContentProps) {
  const pageData = useArdoPageData()
  const { handle } = useArdoPage()
  const routeWidth =
    typeof handle === "object" && handle !== null && "contentWidth" in handle
      ? handle.contentWidth
      : undefined
  const width =
    contentWidth ??
    (routeWidth === "reading" || routeWidth === "page"
      ? routeWidth
      : (pageData?.frontmatter.contentWidth ?? "reading"))
  const hideToc = pageData?.frontmatter.outline === false

  return (
    <div
      className={`ardo-doc-page ${styles.docPage}`}
      data-rail={rail === false || rail === null ? "false" : undefined}
      data-content-width={width}
    >
      <ArdoContent
        editLink={editLink}
        lastUpdated={lastUpdated}
        pageActions={pageActions}
        metaPlacement="footer-on-narrow"
        header={header}
        footer={footer}
        outline={
          outline === undefined ? (
            hideToc ? undefined : (
              <ArdoTOC label={tocLabel} source={tocSource} collapsible />
            )
          ) : (
            outline
          )
        }
      >
        {children}
      </ArdoContent>
      {rail === undefined ? (
        <ArdoPageRail
          editLink={editLink}
          lastUpdated={lastUpdated}
          tocLabel={tocLabel}
          hideToc={hideToc}
          tocSource={tocSource}
        />
      ) : (
        rail
      )}
    </div>
  )
}

function ArdoPageRail({
  editLink,
  lastUpdated,
  tocLabel,
  hideToc = false,
  tocSource,
}: {
  editLink?: { pattern: string; text?: string }
  lastUpdated?: { enabled?: boolean; text?: string; formatOptions?: Intl.DateTimeFormatOptions }
  tocLabel?: string
  hideToc?: boolean
  tocSource?: "metadata" | "dom"
}) {
  const siteConfig = useArdoSiteConfig()
  const locale = useArdoLocale()
  const labels = useArdoLabels()
  const pageData = useArdoPageData()
  const edit = resolveEditLink({ pageData, editLink, siteConfig, labels })
  const updated = resolveLastUpdated({ pageData, lastUpdated, siteConfig, locale, labels })
  const hasMeta = edit.show || updated.show

  if (!hasMeta && hideToc) return null

  return (
    <aside className={`ardo-page-rail ${styles.pageRail}`}>
      {hasMeta && (
        <section className={`ardo-page-rail-section ${styles.pageRailSection}`}>
          <h2 className={styles.pageRailTitle}>{labels.page.label}</h2>
          {edit.show && (
            <a
              href={edit.href}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.pageRailLink}
            >
              <ChromeIcon name="edit" />
              {edit.text}
              <ChromeIcon name="external-link" size={12} />
            </a>
          )}
          {updated.show && (
            <p className={styles.pageRailText}>
              <ChromeIcon name="last-updated" />
              {updated.label}: {updated.text}
            </p>
          )}
        </section>
      )}
      {!hideToc && (
        <section className={`ardo-page-rail-section ${styles.pageRailSection}`}>
          <ArdoTOC label={tocLabel} source={tocSource} />
        </section>
      )}
    </aside>
  )
}

// =============================================================================
// DocLayout Component (legacy alias)
// =============================================================================

type DocLayoutProps = {
  content: ReactNode
}

/**
 * @deprecated Use DocPage or DocContent instead
 */
export function ArdoDocLayout({ content }: DocLayoutProps) {
  return <ArdoDocPage>{content}</ArdoDocPage>
}
