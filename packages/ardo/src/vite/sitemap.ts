import { absoluteSiteUrl } from "../config/site-url"
import type { ResolvedConfig } from "../config/types"
import { spellPagePath } from "../runtime/trailing-slash"
import type { LlmsTextOptions } from "./llms-text"
import { referenceRouteLookup } from "./llms-reference"
import { isDynamicRoutePath, type RouteManifestEntry } from "./route-manifest"
import { getRouteSources, readRouteSources } from "./route-sources"

type PageDates = ReadonlyMap<string, { lastUpdated?: number }>

export type SitemapDateOptions = Pick<LlmsTextOptions, "contentRoutes" | "referenceDirs"> & {
  /** With it, sitemap dates of pages without post dates are the dates those pages show. */
  routesDir?: string
  /** Those dates by route file, as the route table resolves them; read from Git when absent. */
  pageDates?: PageDates
  /** The newest post date of a generated publication index or tag archive route. */
  publicationListingDate?: (filePath: string) => string | undefined
}

/** The dates the route table shows, read without blocking, for `createBuildOutputAssets`. */
export function readSitemapPageDates(
  entries: RouteManifestEntry[],
  config: ResolvedConfig,
  { routesDir, contentRoutes }: SitemapDateOptions & { routesDir: string }
): Promise<PageDates> {
  return readRouteSources({ root: config.root, routesDir, config, routes: entries, contentRoutes })
}

/**
 * The date each page shows as last updated, from its authored source. A generated publication
 * index or tag archive changes with its newest post. Generated reference pages have no date:
 * every build rewrites them, so their file time says nothing about a change.
 */
export function sitemapPageDates(
  entries: RouteManifestEntry[],
  config: ResolvedConfig,
  options: SitemapDateOptions
): ((entry: RouteManifestEntry) => number | undefined) | undefined {
  const { routesDir, contentRoutes } = options
  if (routesDir == null) return undefined
  const dates =
    options.pageDates ??
    getRouteSources({ root: config.root, routesDir, config, routes: entries, contentRoutes })
  const isReference = referenceRouteLookup(options.referenceDirs)
  return (entry) => {
    const listing = options.publicationListingDate?.(entry.filePath)
    if (listing != null) return Date.parse(listing)
    return isReference(entry) == null ? dates.get(entry.filePath)?.lastUpdated : undefined
  }
}

/**
 * When a page last changed: a post's own dates, else the date its page shows as last updated, as
 * `lastUpdated` resolves it from the authored source. Without that resolver, the page file's time.
 * Undefined when the page has no such date, such as a generated reference page. Never later than a
 * pinned `buildTime`, so a build at that moment reports no later change.
 */
export function sitemapLastmod(
  entry: RouteManifestEntry,
  config: Pick<ResolvedConfig, "buildTime">,
  lastUpdated?: (entry: RouteManifestEntry) => number | undefined
): Date | undefined {
  const dated = typeof entry.frontmatter.publishedAt === "string"
  let date = entry.lastmod
  if (!dated && lastUpdated != null) {
    const updated = lastUpdated(entry)
    if (updated == null) return undefined
    date = new Date(updated)
  }
  if (config.buildTime == null) return date
  const pinned = new Date(config.buildTime)
  return date > pinned ? pinned : date
}

export function generateSitemap(
  entries: RouteManifestEntry[],
  config: ResolvedConfig,
  lastUpdated?: (entry: RouteManifestEntry) => number | undefined
) {
  const sitemapConfig = typeof config.seo.sitemap === "object" ? config.seo.sitemap : {}
  const changefreq = sitemapConfig.changefreq ?? "weekly"
  const priority = sitemapConfig.priority ?? 0.7
  const excludedPaths = (sitemapConfig.exclude ?? []).map((prefix) => trimTrailingSlashes(prefix))
  const urls = entries
    .filter(
      (entry) =>
        entry.metadata.sitemap !== false &&
        !isDynamicRoutePath(entry.routePath) &&
        !excludedPaths.some(
          (prefix) => entry.routePath === prefix || entry.routePath.startsWith(`${prefix}/`)
        )
    )
    .map((entry) => {
      const loc = absoluteSiteUrl(
        spellPagePath(entry.publicPath, config.trailingSlash, config.deploymentBase),
        config.siteUrl
      )
      const lastmod = sitemapLastmod(entry, config, lastUpdated)
      return [
        "  <url>",
        `    <loc>${escapeXml(loc)}</loc>`,
        ...(lastmod == null ? [] : [`    <lastmod>${lastmod.toISOString()}</lastmod>`]),
        `    <changefreq>${changefreq}</changefreq>`,
        `    <priority>${priority.toFixed(1)}</priority>`,
        "  </url>",
      ].join("\n")
    })

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    "</urlset>",
    "",
  ].join("\n")
}

function trimTrailingSlashes(prefix: string): string {
  let end = prefix.length
  while (end > 0 && prefix[end - 1] === "/") end--
  return prefix.slice(0, end)
}

function escapeXml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
}
