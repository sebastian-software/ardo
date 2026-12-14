import type { I18nConfig, ResolvedConfig } from "../config/types"
import type { RouteManifestEntry } from "./route-manifest"
import type { RouteInfo } from "./routes-core"

export type LocalizedRouteDiagnostic = {
  fallback?: true
  localeId?: string
  routePath: string
  type: "missing" | "unlocalized"
}

/** Add a route at each missing locale URL using the original file's loader and source. */
export function withRouteFallbacks(
  routes: readonly RouteInfo[],
  i18n: false | I18nConfig | undefined
): readonly RouteInfo[] {
  if (!i18n || i18n.fallback !== "defaultLocale") return routes
  const available = new Set(routes.map((route) => route.path))
  const prefix = `/${i18n.defaultLocale}`
  const targetLocales = i18n.locales.filter(({ id }) => id !== i18n.defaultLocale)
  const aliases = routes.flatMap((route) => {
    if (route.path !== prefix && !route.path.startsWith(`${prefix}/`)) return []
    const suffix = route.path.slice(prefix.length)
    return targetLocales.flatMap(({ id }) => {
      const target = `/${id}${suffix}`
      return available.has(target)
        ? []
        : [{ ...route, path: target, fallbackLocale: i18n.defaultLocale }]
    })
  })
  return [...routes, ...aliases]
}

export function findLocalizedRouteDiagnostics(
  manifest: Array<Pick<RouteManifestEntry, "routePath" | "sourceLocaleId">>,
  config: Pick<ResolvedConfig, "i18n">
): LocalizedRouteDiagnostic[] {
  if (config.i18n === false) return []

  const { diagnostics, localized } = collectLocalizedRoutes(manifest)
  diagnostics.push(...findMissingLocalizedRoutes(localized, config.i18n))

  return diagnostics.sort((left, right) =>
    `${left.routePath}:${left.localeId ?? ""}`.localeCompare(
      `${right.routePath}:${right.localeId ?? ""}`,
      "en"
    )
  )
}

function collectLocalizedRoutes(
  manifest: Array<Pick<RouteManifestEntry, "routePath" | "sourceLocaleId">>
): { diagnostics: LocalizedRouteDiagnostic[]; localized: Map<string, Set<string>> } {
  const diagnostics: LocalizedRouteDiagnostic[] = []
  const localized = new Map<string, Set<string>>()
  for (const entry of manifest) {
    if (entry.sourceLocaleId == null) {
      diagnostics.push({ routePath: entry.routePath, type: "unlocalized" })
    } else {
      const routes = localized.get(entry.sourceLocaleId) ?? new Set<string>()
      routes.add(entry.routePath)
      localized.set(entry.sourceLocaleId, routes)
    }
  }
  return { diagnostics, localized }
}

function findMissingLocalizedRoutes(
  localized: Map<string, Set<string>>,
  i18n: I18nConfig
): LocalizedRouteDiagnostic[] {
  const diagnostics: LocalizedRouteDiagnostic[] = []
  const routePaths = new Set([...localized.values()].flatMap((routes) => [...routes]))
  for (const routePath of routePaths) {
    const fallback =
      i18n.fallback === "defaultLocale" && localized.get(i18n.defaultLocale)?.has(routePath)
    for (const { id: localeId } of i18n.locales) {
      if (!localized.get(localeId)?.has(routePath)) {
        diagnostics.push({
          localeId,
          routePath,
          type: "missing",
          ...(fallback ? { fallback: true } : {}),
        })
      }
    }
  }
  return diagnostics
}

export function formatLocalizedRouteDiagnostics(diagnostics: LocalizedRouteDiagnostic[]): string {
  return diagnostics
    .map((diagnostic) =>
      diagnostic.type === "unlocalized"
        ? `- ${diagnostic.routePath}: move this route under app/routes/<locale>/`
        : `- ${diagnostic.routePath}: missing ${diagnostic.localeId} translation`
    )
    .join("\n")
}

export function reportLocalizedRouteDiagnostics(
  context: { error: (message: string) => never },
  manifest: Array<Pick<RouteManifestEntry, "routePath" | "sourceLocaleId">>,
  config: Pick<ResolvedConfig, "i18n">
) {
  const diagnostics = findLocalizedRouteDiagnostics(manifest, config).filter(
    (entry) => !entry.fallback
  )
  if (diagnostics.length === 0) return

  context.error(
    `[ardo] i18n requires a complete static route tree for every configured locale:\n${formatLocalizedRouteDiagnostics(diagnostics)}`
  )
}
