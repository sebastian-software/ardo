import type { ArdoEditLink as EditLinkOption } from "../runtime/hooks"
import { ChromeIcon } from "./chrome-icons"
import { joinClassNames } from "./classnames"
import * as docStyles from "./DocPage.css"
import * as footerStyles from "./Footer.css"
import {
  type LastUpdatedOption,
  resolveEditLink,
  resolveLastUpdated,
  useArticleMeta,
  usePageMetaInput,
} from "./page-meta"

export type ArdoEditLinkProps = {
  /** Override the site's edit link settings. */
  editLink?: EditLinkOption
  className?: string
}

export type ArdoLastUpdatedProps = {
  /** Override the site's last-updated settings. */
  lastUpdated?: LastUpdatedOption
  className?: string
}

/** A link to edit the current page, when its source and edit link configuration are available. */
export function ArdoEditLink({ editLink, className }: ArdoEditLinkProps = {}) {
  const edit = resolveEditLink({ ...usePageMetaInput(), editLink })
  return <PageEditLink edit={edit} className={joinClassNames(footerStyles.editLink, className)} />
}

/** The current page's date, formatted for its locale when last-updated information is enabled. */
export function ArdoLastUpdated({ lastUpdated, className }: ArdoLastUpdatedProps = {}) {
  const updated = resolveLastUpdated({ ...usePageMetaInput(), lastUpdated })
  return (
    <PageLastUpdated
      updated={updated}
      className={joinClassNames(footerStyles.updatedText, className)}
    />
  )
}

export function ArticleFooterMeta({
  editLink,
  lastUpdated,
  placement,
}: {
  editLink?: EditLinkOption
  lastUpdated?: LastUpdatedOption
  placement: "footer" | "footer-on-narrow"
}) {
  const { edit, updated } = useArticleMeta({ editLink, lastUpdated })
  if (!edit.show && !updated.show) return null

  return (
    <div
      className={joinClassNames(
        "ardo-content-meta",
        footerStyles.contentMeta,
        placement === "footer-on-narrow" && docStyles.narrowPageMeta
      )}
    >
      <PageEditLink edit={edit} className={footerStyles.editLink} />
      <PageLastUpdated updated={updated} className={footerStyles.updatedText} />
    </div>
  )
}

export function PageEditLink({
  edit,
  className,
}: {
  edit: ReturnType<typeof resolveEditLink>
  className: string
}) {
  if (!edit.show) return null
  return (
    <a
      href={edit.href}
      target="_blank"
      rel="noopener noreferrer"
      className={`ardo-edit-link ${className}`}
    >
      <ChromeIcon name="edit" />
      {edit.text}
      <ChromeIcon name="external-link" size={12} />
    </a>
  )
}

export function PageLastUpdated({
  updated,
  className,
  block = false,
}: {
  updated: ReturnType<typeof resolveLastUpdated>
  className: string
  block?: boolean
}) {
  if (!updated.show) return null
  const Tag = block ? "p" : "span"
  return (
    <Tag className={`ardo-last-updated ${className}`}>
      <ChromeIcon name="last-updated" />
      {updated.label}: {updated.text}
    </Tag>
  )
}
