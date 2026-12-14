import type { ReactNode } from "react"

import { useArdoPageData } from "../runtime/hooks"
import { useArdoPage } from "../runtime/page-context"
import { PageEditLink, PageLastUpdated } from "./ArticleMeta"
import { useArticleMeta } from "./page-meta"
import { ArdoContent, type ArdoContentProps } from "./Content"
import * as styles from "./DocPage.css"
import { ArdoLayout } from "./Layout"
import { ArdoTOC } from "./Toc"

// =============================================================================
// DocPage Component (includes Layout - for backwards compatibility)
// =============================================================================

export type ArdoDocPageProps = ArdoDocContentProps

/**
 * An article and outline in a basic layout. Use `ArdoRoot` for the
 * documentation shell with a header, sidebar, and footer.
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
 * surrounding layout. Use it in the MDX wrapper supplied through
 * `ArdoRoot`'s `components` prop to customize these parts of a page.
 */
export function ArdoDocContent({
  children,
  editLink,
  lastUpdated,
  pageActions,
  tocLabel,
  tocSource,
  breadcrumb,
  header,
  footer,
  pager,
  outline,
  rail,
  contentWidth,
}: ArdoDocContentProps) {
  const pageData = useArdoPageData()
  const { handle } = useArdoPage()
  const width =
    contentWidth ?? handle?.contentWidth ?? pageData?.frontmatter.contentWidth ?? "reading"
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
        breadcrumb={breadcrumb}
        header={header}
        footer={footer}
        pager={pager}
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
  editLink?: ArdoContentProps["editLink"]
  lastUpdated?: ArdoContentProps["lastUpdated"]
  tocLabel?: string
  hideToc?: boolean
  tocSource?: "metadata" | "dom"
}) {
  const { labels, edit, updated } = useArticleMeta({ editLink, lastUpdated })
  const hasMeta = edit.show || updated.show

  if (!hasMeta && hideToc) return null

  return (
    <aside className={`ardo-page-rail ${styles.pageRail}`}>
      {hasMeta && (
        <section className={`ardo-page-rail-section ${styles.pageRailSection}`}>
          <h2 className={styles.pageRailTitle}>{labels.page.label}</h2>
          <PageEditLink edit={edit} className={styles.pageRailLink} />
          <PageLastUpdated updated={updated} className={styles.pageRailText} block />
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
