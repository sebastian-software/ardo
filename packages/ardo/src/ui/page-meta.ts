import {
  type ArdoEditLink,
  type ArdoSiteConfig,
  useArdoLabels,
  useArdoPageData,
  useArdoSiteConfig,
} from "../runtime/hooks"
import { useArdoLocale } from "../runtime/locale"
import { useArdoPath } from "../runtime/page-context"

export type LastUpdatedOption = {
  enabled?: boolean
  text?: string
  formatOptions?: Intl.DateTimeFormatOptions
}

/** What the article footer and the page rail need to show a page's edit link and date. */
export type PageMetaInput = {
  pageData: ReturnType<typeof useArdoPageData>
  siteConfig: ArdoSiteConfig
  labels: ReturnType<typeof useArdoLabels>
  /** Overrides the site's `editLink`. */
  editLink?: ArdoEditLink
  /** Overrides the site's `lastUpdated`. */
  lastUpdated?: LastUpdatedOption
  locale?: string
  path?: string
}

/** Resolve the edit URL for the current Markdown page, honoring its opt-out. */
export function resolveEditLink(input: PageMetaInput) {
  const resolved = input.editLink ?? input.siteConfig.editLink
  const page = input.pageData
  const pattern = resolved?.pattern
  let href: string | undefined
  if (page != null && page.relativePath !== "" && page.frontmatter.editLink !== false) {
    if (typeof pattern === "function") {
      href = pattern({
        relativePath: page.sourcePath ?? page.relativePath,
        path: input.path ?? "/",
        locale: input.locale ?? "en",
        frontmatter: page.frontmatter,
      })
    } else if (pattern) {
      href = pattern.replace(
        ":path",
        page.relativePath
          .split("/")
          .map((part) => encodeURIComponent(part))
          .join("/")
      )
    }
  }
  return {
    href: href || undefined,
    text: resolved?.text ?? input.labels.page.edit,
    show: Boolean(href),
  }
}

/**
 * The last-updated date of the current page, formatted for the locale in UTC. Hidden unless
 * the option is supplied and enabled, the page has a date, and the page does not set
 * `lastUpdated: false`.
 */
export function resolveLastUpdated(input: PageMetaInput) {
  const resolved = input.lastUpdated ?? input.siteConfig.lastUpdated
  const value = input.pageData?.lastUpdated
  const show =
    input.pageData?.frontmatter.lastUpdated !== false &&
    resolved != null &&
    resolved.enabled !== false &&
    typeof value === "number" &&
    Number.isFinite(value)
  const formatOptions = {
    timeZone: "UTC",
    ...(resolved?.formatOptions ?? {
      year: "numeric" as const,
      month: "long" as const,
      day: "numeric" as const,
    }),
  }
  return {
    label: resolved?.text ?? input.labels.page.lastUpdated,
    text: show
      ? new Date(value).toLocaleDateString(input.locale ?? "en", formatOptions)
      : undefined,
    show,
  }
}

export function usePageMetaInput() {
  return {
    pageData: useArdoPageData(),
    siteConfig: useArdoSiteConfig(),
    labels: useArdoLabels(),
    locale: useArdoLocale(),
    path: useArdoPath(),
  }
}

export function useArticleMeta({
  editLink,
  lastUpdated,
}: {
  editLink?: ArdoEditLink
  lastUpdated?: LastUpdatedOption
}) {
  const input = { ...usePageMetaInput(), editLink, lastUpdated }
  return {
    edit: resolveEditLink(input),
    updated: resolveLastUpdated(input),
    labels: input.labels,
  }
}
