// Browser-safe: the browser derives link addresses with this module, so it
// must not import Node APIs or build tooling.
import type { I18nConfig, ResolvedConfig } from "../config/types"

import { getDefaultLocaleId, getLocalePrefix } from "../config/i18n"
import { absoluteSiteUrl } from "../config/site-url"
import { getCurrentVersion, isVersionedRoute } from "../config/versioning"

export type RouteIdentity = {
  versionId?: string
  localeId?: string
  routePath: string
  publicPath: string
}

export type RouteIdentityInput = {
  basePath?: string
  i18n?: false | I18nConfig
  localeId?: string
  routePath: string
  versionId?: string
}

export function createRouteIdentity(input: RouteIdentityInput): RouteIdentity {
  const routePath = normalizeRoutePath(input.routePath)
  const localeId = normalizeOptionalSegment(input.localeId)
  const versionId = normalizeOptionalSegment(input.versionId)

  return {
    ...(versionId == null ? {} : { versionId }),
    ...(localeId == null ? {} : { localeId }),
    routePath,
    publicPath: buildPublicPath({
      basePath: input.basePath,
      localeId: getLocalePrefix(input.i18n, localeId),
      routePath,
    }),
  }
}

export function createCurrentRouteIdentity(
  routePath: string,
  config: Pick<ResolvedConfig, "base" | "i18n" | "versioning"> & { deploymentBase?: string },
  options: { localeId?: string } = {}
): RouteIdentity {
  const versioned = isVersionedRoute(routePath, config.versioning)
  return createRouteIdentity({
    basePath:
      versioned && config.versioning !== false
        ? (getCurrentVersion(config.versioning)?.path ?? config.base)
        : (config.deploymentBase ?? config.base),
    i18n: config.i18n,
    localeId: options.localeId ?? getDefaultLocaleId(config.i18n),
    routePath,
    versionId: !versioned || config.versioning === false ? undefined : config.versioning.current,
  })
}

/** Resolve the optional leading locale in an authored source route. */
export function createSourceRouteIdentity(
  routePath: string,
  config: Parameters<typeof createCurrentRouteIdentity>[1]
): RouteIdentity {
  const segments = routePath.split("/").filter(Boolean)
  const localeId =
    config.i18n === false
      ? undefined
      : config.i18n.locales.find((locale) => locale.id === segments[0])?.id
  return createCurrentRouteIdentity(
    localeId == null ? routePath : `/${segments.slice(1).join("/")}`,
    config,
    { localeId }
  )
}

export function buildPublicPath(input: {
  basePath?: string
  localeId?: string
  routePath: string
}): string {
  const baseSegments = splitPathSegments(input.basePath ?? "/")
  const localeSegment = normalizeOptionalSegment(input.localeId)
  const routeSegments = splitPathSegments(normalizeRoutePath(input.routePath))
  const segments = localeSegment == null ? baseSegments : [...baseSegments, localeSegment]
  segments.push(...routeSegments)

  if (segments.length === 0) {
    return "/"
  }

  const path = `/${segments.join("/")}`
  return routeSegments.length === 0 ? `${path}/` : path
}

/**
 * The absolute URL of a route path or file under the deployment base, such as the sitemap's
 * address in robots.txt. Without `siteUrl`, the public path itself.
 */
export function toAbsoluteUrl(
  routePath: string,
  config: { deploymentBase: string; siteUrl: string }
): string {
  return absoluteSiteUrl(
    buildPublicPath({ basePath: config.deploymentBase, routePath }),
    config.siteUrl
  )
}

export function normalizeRoutePath(routePath: string): string {
  const segments = splitPathSegments(routePath)
  return segments.length === 0 ? "/" : `/${segments.join("/")}`
}

function splitPathSegments(value: string): string[] {
  return value
    .trim()
    .replaceAll("\\", "/")
    .split("/")
    .map((segment) => segment.trim())
    .filter(Boolean)
}

function normalizeOptionalSegment(value: string | undefined): string | undefined {
  if (value == null) {
    return undefined
  }

  const segments = splitPathSegments(value)
  return segments.length === 0 ? undefined : segments.join("/")
}
