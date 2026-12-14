import type { DocumentationVersioningConfig, I18nConfig } from "../config/types"

import { createSourceRouteIdentity } from "./route-identity"

/**
 * The site config fields that decide public route addresses. The build passes its resolved
 * config; the browser passes `virtual:ardo/config`, which carries the same values.
 */
export type RouteLinkConfig = {
  base?: string
  deploymentBase?: string
  i18n?: false | I18nConfig
  versioning?: DocumentationVersioningConfig | false
}

/** Link data both render sides derive from the logical paths of every route. */
export type RouteLinks = {
  /** Every logical path, so links can tell dotted pages from static files. */
  paths: ReadonlySet<string>
  /** Public address per logical path when a route can be mounted at a different URL. */
  publicPaths: ReadonlyMap<string, string>
}

/**
 * Public address of an authored route when using directory-based versioning or unprefixed
 * default-language URLs, for example `/v6/guide/intro` for `/en/guide/intro`.
 */
export function resolveRoutePublicPath(
  routePath: string,
  config: RouteLinkConfig | undefined
): string | undefined {
  const versioning = config?.versioning ?? false
  const i18n = config?.i18n ?? false
  if (
    (versioning === false || versioning.directories == null) &&
    (i18n === false || i18n.prefixDefaultLocale !== false)
  )
    return
  return createSourceRouteIdentity(routePath, {
    base: config?.base ?? "/",
    deploymentBase: config?.deploymentBase,
    i18n,
    versioning,
  }).publicPath
}

const cache = new WeakMap<
  readonly string[],
  { config: RouteLinkConfig | undefined; links: RouteLinks }
>()

/**
 * Derive the link data for a site's logical paths. The result is cached per paths array and
 * config, so prerendering many pages derives every public address only once.
 */
export function getRouteLinks(
  paths: readonly string[],
  config: RouteLinkConfig | undefined
): RouteLinks {
  const cached = cache.get(paths)
  if (cached != null && cached.config === config) return cached.links
  const publicPaths = new Map<string, string>()
  for (const routePath of paths) {
    const publicPath = resolveRoutePublicPath(routePath, config)
    if (publicPath != null) publicPaths.set(routePath, publicPath)
  }
  const links = { paths: new Set(paths), publicPaths }
  cache.set(paths, { config, links })
  return links
}

/**
 * Public address per link target for one page. Besides every logical path, a localized site
 * also maps the paths of the page's locale without their locale prefix, so `/guide/intro` on a
 * German page reaches the German guide.
 */
export function createRouteHrefs(
  paths: readonly string[],
  config: RouteLinkConfig | undefined,
  pagePath: string
): ReadonlyMap<string, string> {
  const { publicPaths } = getRouteLinks(paths, config)
  const result = new Map(publicPaths)
  const i18n = config?.i18n
  if (i18n != null && i18n !== false && result.size > 0) {
    const locale =
      i18n.locales.find((entry) => pagePath.split("/")[1] === entry.id)?.id ?? i18n.defaultLocale
    for (const [logical, publicPath] of publicPaths) {
      if (logical === `/${locale}` || logical.startsWith(`/${locale}/`))
        result.set(logical.slice(locale.length + 1) || "/", publicPath)
    }
  }
  return result
}
