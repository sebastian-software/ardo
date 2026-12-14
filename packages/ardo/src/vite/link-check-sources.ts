import type { Issue } from "ferrolink"
import path from "node:path"

import type { ResolvedConfig } from "../config/types"
import { resolveArdoHref } from "../runtime/page-context"
import { createRouteHrefs, getRouteLinks } from "../shared/route-links"
import { trimSlashes } from "../shared/url"
import type { AuthoredMarkdownReference } from "./markdown-links-plugin"
import { normalizePath } from "./path-utils"
import { isDynamicRoutePath, type RouteManifestEntry } from "./route-manifest"

type SourcePage = { file: string; references: LinkReference[] }
type LinkReference = AuthoredMarkdownReference & { href: string }
export type LinkCheckSources = Map<string, SourcePage>

/** Join prerendered HTML paths to the files and references that produced them. */
export function createLinkCheckSources(
  routes: RouteManifestEntry[],
  config: ResolvedConfig,
  markdownLinks: ReadonlyMap<string, AuthoredMarkdownReference[]> | undefined
): LinkCheckSources {
  const links = createDiagnosticLinks(routes, config)
  const pages: LinkCheckSources = new Map()
  for (const route of routes) {
    if (isDynamicRoutePath(route.routePath)) continue
    const output = trimSlashes(route.publicPath.slice(config.deploymentBase.length - 1))
    const file = normalizePath(path.relative(config.root, route.filePath))
    const page = links.page(route)
    const references = (markdownLinks?.get(normalizePath(route.filePath)) ?? []).map(
      (reference) => ({
        ...reference,
        href: reference.authoredJsx
          ? reference.renderedDestination
          : resolveArdoHref(reference.renderedDestination, page, links.paths),
      })
    )
    pages.set(output === "" ? "index.html" : `${output}/index.html`, { file, references })
  }
  return pages
}

function routePathWithLocale(route: RouteManifestEntry): string {
  return route.sourceLocaleId == null
    ? route.routePath
    : `/${route.sourceLocaleId}${route.routePath}`
}

function createDiagnosticLinks(routes: RouteManifestEntry[], config: ResolvedConfig) {
  const logical = routes.map((route) => routePathWithLocale(route))
  const hrefsByLocale = new Map<string | undefined, ReadonlyMap<string, string>>()
  return {
    paths: getRouteLinks(logical, config).paths,
    page(route: RouteManifestEntry) {
      const pagePath = routePathWithLocale(route)
      const locale = route.identity.localeId
      let routeHrefs = hrefsByLocale.get(locale)
      if (routeHrefs == null) {
        routeHrefs = createRouteHrefs(logical, config, pagePath)
        hrefsByLocale.set(locale, routeHrefs)
      }
      return { base: config.base, path: pagePath, trailingSlash: config.trailingSlash, routeHrefs }
    },
  }
}

/** Print Markdown coordinates when an emitted reference matches an authored occurrence. */
export function formatSiteLinkIssues(
  issues: readonly Issue[],
  pages: LinkCheckSources = new Map(),
  { assumePresent, base }: { assumePresent: readonly string[]; base: string }
): string[] {
  const seen = new Set<LinkReference>()
  const messages = issues.map((issue) => {
    const page = pages.get(issue.source)
    const reference = page?.references.find(
      (entry) => !seen.has(entry) && entry.origin === issue.origin && entry.href === issue.href
    )
    if (reference != null) seen.add(reference)
    const file = reference?.sourceFile ?? page?.file ?? issue.source
    const source =
      reference != null
        ? `${file}:${reference.line}:${reference.column}`
        : page == null && issue.line > 0
          ? `${file}:${issue.line}`
          : file
    const reason = reference?.unresolvedFile
      ? "unresolved Markdown file link"
      : issueLabel(issue.kind)
    return `${source} ${reason} ${reference?.destination ?? issue.href}`
  })
  // An unrelated public asset or Markdown twin can hide a missing source file from HTML checking.
  for (const page of pages.values()) {
    for (const reference of page.references) {
      if (!reference.unresolvedFile || seen.has(reference)) continue
      const target = reference.href.split(/[?#]/u, 1)[0]
      if (
        assumePresent.some((glob) =>
          glob.startsWith("/")
            ? path.posix.matchesGlob(target, glob)
            : target.startsWith(base) && path.posix.matchesGlob(target.slice(base.length), glob)
        )
      )
        continue
      messages.push(
        `${reference.sourceFile ?? page.file}:${reference.line}:${reference.column} unresolved Markdown file link ${reference.destination}`
      )
    }
  }
  return messages
}

function issueLabel(kind: Issue["kind"]): string {
  switch (kind) {
    case "broken_link":
      return "broken link"
    case "missing_anchor":
      return "missing anchor"
    case "outside_base":
      return "link outside base"
    default:
      return kind
  }
}
