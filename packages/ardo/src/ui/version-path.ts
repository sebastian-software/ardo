import type { ArdoConfig, DocumentationVersion } from "../config/types"
import { getLocalePrefix } from "../config/i18n"
import { spellPagePath } from "../runtime/trailing-slash"
import { collapseSlashes, joinUrlPath, normalizeBasePath } from "../shared/url"

/** Address of the target documentation version's start page. */
export function getVersionStartHref(
  version: Pick<DocumentationVersion, "path" | "locales">,
  locale: string | undefined,
  config: Pick<ArdoConfig, "trailingSlash" | "base" | "i18n"> & { deploymentBase?: string }
): string {
  const targetLocale =
    version.locales == null || version.locales.includes(locale ?? "") ? locale : version.locales[0]
  return spellPagePath(
    joinUrlPath(version.path, getLocalePrefix(config.i18n, targetLocale) ?? ""),
    config.trailingSlash,
    config.deploymentBase ?? config.base
  )
}

/**
 * Address of the same page in another documentation version. `pagePath` is
 * the page path without the site base, as `useArdoPath()` reports it, and
 * `targetVersionPath` a resolved version path, which includes the deployment
 * base. Repeated slashes in `pagePath` collapse, so the result always stays on the site.
 */
export function getVersionHref(
  pagePath: string,
  targetVersionPath: string,
  options: { locale?: string; locales?: string[]; i18n?: ArdoConfig["i18n"] } = {}
): string {
  pagePath = collapseSlashes(pagePath)
  if (options.locales != null || (options.i18n && options.i18n.prefixDefaultLocale === false)) {
    const segments = pagePath.split("/").filter(Boolean)
    if (options.locale != null && segments[0] === options.locale) segments.shift()
    const targetLocale =
      options.locales == null || options.locales.includes(options.locale ?? "")
        ? options.locale
        : options.locales[0]
    const prefix = getLocalePrefix(options.i18n, targetLocale)
    if (prefix != null) segments.unshift(prefix)
    pagePath = segments.length === 0 ? "/" : `/${segments.join("/")}`
  }
  const target = normalizeBasePath(targetVersionPath)
  return pagePath === "/" || pagePath === "" ? target : `${target.replace(/\/$/u, "")}${pagePath}`
}

/**
 * The page path with the current locale segment swapped for the target one. Repeated slashes
 * collapse, so the result never reads as a protocol-relative URL such as `//host/page`.
 */
export function getLocalizedPath(
  pagePath: string,
  currentLocale: string,
  targetLocale: string
): string {
  const pathname = collapseSlashes(pagePath)
  const segments = pathname.split("/")
  const localeIndex = segments.indexOf(currentLocale)
  if (localeIndex === -1) return pathname

  segments[localeIndex] = targetLocale
  return segments.join("/") || "/"
}

export function getLocaleFromPath(pathname: string, localeIds: string[]): string | undefined {
  const segments = pathname.split("/")
  let activeLocale: string | undefined
  let activeLocaleIndex = Number.POSITIVE_INFINITY

  for (const localeId of localeIds) {
    const localeIndex = segments.indexOf(localeId)
    if (localeIndex !== -1 && localeIndex < activeLocaleIndex) {
      activeLocale = localeId
      activeLocaleIndex = localeIndex
    }
  }

  return activeLocale
}
