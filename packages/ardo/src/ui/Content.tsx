import { Children, Fragment, isValidElement, type ReactNode } from "react"
import { ArdoLink } from "../runtime/page"
import { useArdoPath } from "../runtime/page-context"

import {
  type ArdoEditLink,
  useArdoLabels,
  useArdoPageData,
  useArdoSidebar,
  useArdoSiteConfig,
} from "../runtime/hooks"
import { getPrevNextLinks } from "../runtime/sidebar-utils"
import { useBareContent } from "./BareContent"
import { ArticleFooterMeta } from "./ArticleMeta"
import { ArdoBreadcrumb } from "./Breadcrumb"
import { ChromeIcon } from "./chrome-icons"
import { ardoContent } from "./content.css"
import * as docStyles from "./DocPage.css"
import * as footerStyles from "./Footer.css"
import type { LastUpdatedOption } from "./page-meta"
import { joinClassNames } from "./classnames"
import { ArdoPageActions } from "./PageActions"
import { ArdoPageBanner } from "./components/Banner"
import { getNodeText } from "./text-content"
import { ArdoVersionBanner } from "./site-controls"

export type ArdoContentProps = {
  children: ReactNode
  /** Edit link configuration (overrides ArdoSiteConfig) */
  editLink?: ArdoEditLink
  /** Last updated configuration (overrides ArdoSiteConfig) */
  lastUpdated?: LastUpdatedOption
  /** Where to render edit/updated metadata (default: footer) */
  metaPlacement?: "footer" | "footer-on-narrow" | "none"
  /** Optional in-page navigation, displayed after the article heading. */
  outline?: ReactNode
  /** Replace the breadcrumb; false or null omits it. Undefined keeps the default. */
  breadcrumb?: ReactNode
  /** Replace the article heading; false omits it. Undefined keeps the default. */
  header?: ReactNode
  /** Replace edit/updated metadata and the default pager; false omits them. */
  footer?: ReactNode
  /** Replace only the previous/next links; false or null omits them. */
  pager?: ReactNode
  /** Copy page and View as Markdown in the heading; false hides them. Defaults to ArdoRoot's setting. */
  pageActions?: boolean
}

/**
 * The article of a documentation page: title, lede, the page content, edit link, last-updated
 * date, and previous and next links.
 */
export function ArdoContent({
  children,
  editLink,
  lastUpdated,
  metaPlacement = "footer",
  outline,
  breadcrumb,
  header,
  footer,
  pager,
  pageActions,
}: ArdoContentProps) {
  const isBare = useBareContent()
  const pageData = useArdoPageData()
  const siteConfig = useArdoSiteConfig()

  if (isBare) {
    return (
      <>
        <ContentBanner />
        <div className={`ardo-content-body ${docStyles.contentBody} ${ardoContent}`}>
          {children}
        </div>
      </>
    )
  }

  const actionsPath = resolvePageActionsPath({ pageActions, pageData, siteConfig })
  const pagerContent = pager === undefined && footer === undefined ? <ArdoPrevNext /> : pager

  return (
    <article className={`ardo-content ${docStyles.contentContainer}`}>
      <ArdoVersionBanner />
      <ContentBanner />
      {breadcrumb === undefined ? <ArdoBreadcrumb /> : breadcrumb}
      {header === undefined ? (
        <ContentHeader
          title={pageData?.frontmatter.title ?? ""}
          description={pageData?.frontmatter.description ?? ""}
          showDescription={shouldShowDescription(
            pageData?.frontmatter.description ?? "",
            pageData?.frontmatter.lede,
            children
          )}
          markdownPath={actionsPath}
        />
      ) : (
        header
      )}
      {outline}
      <div className={`ardo-content-body ${docStyles.contentBody} ${ardoContent}`}>{children}</div>
      {footer === undefined && metaPlacement !== "none" ? (
        <ArticleFooterMeta
          editLink={editLink}
          lastUpdated={lastUpdated}
          placement={metaPlacement}
        />
      ) : (
        footer
      )}
      {pagerContent}
    </article>
  )
}

/** The page's frontmatter banner. Keyed by path, so a dismissal does not carry over to the next page. */
function ContentBanner() {
  const pageData = useArdoPageData()
  const pathname = useArdoPath()
  const banner = pageData?.frontmatter.banner
  if (banner == null) return null
  const config = typeof banner === "string" ? { content: banner } : banner
  return <ArdoPageBanner key={pathname} banner={config} />
}

/**
 * The Markdown file the heading's page actions link to, or `undefined` when they stay hidden:
 * the page has no Markdown file, or ArdoRoot, ArdoDocContent, or the page's frontmatter opted out.
 */
function resolvePageActionsPath({
  pageActions,
  pageData,
  siteConfig,
}: {
  pageActions: boolean | undefined
  pageData: ReturnType<typeof useArdoPageData>
  siteConfig: ReturnType<typeof useArdoSiteConfig>
}): string | undefined {
  const enabled =
    (pageActions ?? siteConfig.pageActions ?? true) && pageData?.frontmatter.pageActions !== false
  return enabled ? pageData?.markdownPath : undefined
}

function ContentHeader({
  description,
  markdownPath,
  showDescription,
  title,
}: {
  description: string
  /** Set when the page's Markdown actions should show. */
  markdownPath: string | undefined
  showDescription: boolean
  title: string
}) {
  if (title === "") return null
  return (
    <header className={`ardo-content-header ${docStyles.contentHeader}`}>
      <h1 className={`ardo-content-title ${docStyles.contentTitle}`}>{title}</h1>
      {showDescription && (
        <p className={`ardo-content-description ${docStyles.contentDescription}`}>{description}</p>
      )}
      {markdownPath !== undefined && <ArdoPageActions markdownPath={markdownPath} />}
    </header>
  )
}

function shouldShowDescription(description: string, lede: unknown, children: ReactNode): boolean {
  if (description === "" || lede === false) return false

  const firstParagraphText = getFirstParagraphText(children)
  if (firstParagraphText == null) return true

  return normalizeText(firstParagraphText) !== normalizeText(description)
}

function getFirstParagraphText(children: ReactNode): string | undefined {
  for (const child of Children.toArray(children)) {
    const result = readFirstParagraphCandidate(child)
    if (result.action === "continue") {
      continue
    }
    return result.text
  }

  return undefined
}

type ParagraphCandidate = { action: "continue" } | { action: "return"; text: string | undefined }

function readFirstParagraphCandidate(child: ReactNode): ParagraphCandidate {
  if (!isValidElement<{ children?: ReactNode }>(child)) {
    return typeof child === "string" && child.trim() === ""
      ? { action: "continue" }
      : { action: "return", text: undefined }
  }

  if (child.type === Fragment) {
    const nested = getFirstParagraphText(child.props.children)
    return nested == null ? { action: "continue" } : { action: "return", text: nested }
  }

  if (child.type !== "p") {
    return { action: "return", text: undefined }
  }

  return { action: "return", text: getNodeText(child.props.children) }
}

function normalizeText(value: string): string {
  return value.replaceAll(/\s+/g, " ").trim()
}

export type ArdoPrevNextProps = {
  className?: string
}

/** Pager for the current page, based on the sidebar and page frontmatter. */
export function ArdoPrevNext({ className }: ArdoPrevNextProps = {}) {
  const sidebar = useArdoSidebar()
  const pathname = useArdoPath()
  const pageData = useArdoPageData()
  const { prev, next } = getPrevNextLinks(sidebar, pathname, pageData?.frontmatter)
  const labels = useArdoLabels()
  const prevLink = prev?.to ?? prev?.href ?? ""
  const nextLink = next?.to ?? next?.href ?? ""
  const hasPrev = prevLink !== ""
  const hasNext = nextLink !== ""
  if (!hasPrev && !hasNext) return null

  return (
    <nav
      className={joinClassNames("ardo-pager", footerStyles.prevNext, className)}
      aria-label={labels.page.navigation}
    >
      {hasPrev ? (
        <ArdoLink
          to={prevLink}
          className={`ardo-pager-link ardo-pager-link--previous ${footerStyles.prevLink}`}
        >
          <span className={footerStyles.prevNextLabel}>
            <ChromeIcon name="previous-next" className={footerStyles.previousArrow} />
            {labels.page.previous}
          </span>
          <span className={footerStyles.prevNextTitle}>{prev?.text}</span>
        </ArdoLink>
      ) : (
        <div />
      )}
      {hasNext ? (
        <ArdoLink
          to={nextLink}
          className={`ardo-pager-link ardo-pager-link--next ${footerStyles.nextLink}`}
        >
          <span className={`${footerStyles.prevNextLabel} ${footerStyles.nextLabel}`}>
            {labels.page.next}
            <ChromeIcon name="previous-next" className={footerStyles.nextArrow} />
          </span>
          <span className={footerStyles.prevNextTitle}>{next?.text}</span>
        </ArdoLink>
      ) : (
        <div />
      )}
    </nav>
  )
}
