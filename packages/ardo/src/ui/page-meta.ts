import type { useArdoLabels, useArdoPageData, useArdoSiteConfig } from "../runtime/hooks"

export type EditLinkOption = { pattern: string; text?: string }

export type LastUpdatedOption = {
  enabled?: boolean
  text?: string
  formatOptions?: Intl.DateTimeFormatOptions
}

/** What the article footer and the page rail need to show a page's edit link and date. */
export type PageMetaInput = {
  pageData: ReturnType<typeof useArdoPageData>
  siteConfig: ReturnType<typeof useArdoSiteConfig>
  labels: ReturnType<typeof useArdoLabels>
  /** Overrides the site's `editLink`. */
  editLink?: EditLinkOption
  /** Overrides the site's `lastUpdated`. */
  lastUpdated?: LastUpdatedOption
  locale?: string
}

/**
 * The edit link of the current page: the `editLink` pattern with `:path` replaced by the page's
 * source path, each segment percent-encoded. Hidden when the page sets `editLink: false`.
 */
export function resolveEditLink(input: PageMetaInput) {
  const resolved = input.editLink ?? input.siteConfig.editLink
  const pattern = resolved?.pattern ?? ""
  const relativePath = input.pageData?.relativePath ?? ""
  const show =
    input.pageData?.frontmatter.editLink !== false && pattern !== "" && relativePath !== ""
  return {
    href: show
      ? pattern.replace(
          ":path",
          relativePath
            .split("/")
            .map((part) => encodeURIComponent(part))
            .join("/")
        )
      : undefined,
    text: resolved?.text ?? input.labels.page.edit,
    show,
  }
}

/**
 * The last-updated date of the current page, formatted for the locale in UTC. Hidden unless
 * `lastUpdated.enabled` is set, the page has a date, and the page does not set
 * `lastUpdated: false`.
 */
export function resolveLastUpdated(input: PageMetaInput) {
  const resolved = input.lastUpdated ?? input.siteConfig.lastUpdated
  const value = input.pageData?.lastUpdated
  const show =
    input.pageData?.frontmatter.lastUpdated !== false &&
    resolved?.enabled === true &&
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
