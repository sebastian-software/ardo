import { getDefaultLocaleId } from "../config/i18n"
import { absoluteSiteUrl } from "../config/site-url"
import type { ResolvedConfig } from "../config/types"
import { spellPagePath } from "../runtime/trailing-slash"
import { formatTitleFromName } from "../shared/title-case"
import { resolveSectionLabel } from "../ui/section-kinds"
import { shiftHeadings } from "./llms-headings"
import {
  appendIndexGuidance,
  appendIndexLinks,
  appendRelatedExports,
  escapeLinkText,
  oneLine,
  scopedFile,
} from "./llms-output-links"
import { toPageMarkdownFileName, toPageMarkdownPath, type LlmsBodyRenderer } from "./llms-pages"
import { collapseReferences, type LlmsLink } from "./llms-reference"
import type {
  LlmsExporter,
  LlmsRouteEntry,
  LlmsScope,
  LlmsTextAssetRenderer,
  OrderedPage,
  ResolvedLlmsConfig,
} from "./llms-text"
import { toAbsoluteUrl } from "./route-identity"
import type { RouteManifestEntry } from "./route-manifest"

export function renderIndex(scope: LlmsScope, exporter: LlmsExporter): string {
  const { config, llms, options } = exporter
  const lines = createHeaderLines(llms, config)
  appendIndexGuidance(lines, exporter)

  // With per-page files, each link names the page's Markdown instead of its HTML route.
  const linkUrl = (entry: RouteManifestEntry) =>
    llms.pages
      ? absoluteSiteUrl(toPageMarkdownPath(entry.publicPath), config.siteUrl)
      : toAbsolutePageUrl(entry.publicPath, config)

  appendDocsSections(lines, collapseReferences(scope.pages, options.referenceDirs), linkUrl)
  appendIndexLinks(lines, scope, exporter)

  return `${lines.join("\n").trimEnd()}\n`
}

export function renderFull(
  scope: LlmsScope,
  { config, llms, ...guidance }: LlmsExporter,
  renderBody: LlmsBodyRenderer
): string {
  const lines = createHeaderLines(llms, config, scope.section)
  if (scope.section == null) appendRelatedExports(lines, scope, { config, llms, ...guidance })
  for (const { entry } of scope.pages) {
    lines.push(...fullPageLines(entry, config, renderBody))
  }

  return `${lines.join("\n")}\n`
}

function fullPageLines(
  entry: LlmsRouteEntry,
  config: ResolvedConfig,
  renderBody: LlmsBodyRenderer
): string[] {
  const title = getEntryTitle(entry)
  const description = entry.metadata.description
  const content = renderBody(entry, title)
  const lines = [`## ${title}`, ""]
  if (description != null) lines.push(description, "")
  lines.push(`Source: ${toAbsolutePageUrl(entry.publicPath, config)}`, "")
  // The page title is the `##` above, so the page's own headings move one level down.
  if (content.trim() !== "") lines.push(shiftHeadings(content, 1), "")
  return lines
}

/**
 * One Markdown file per page: a `#` title, the description, the source URL, then the same body
 * as the page's `llms-full.txt` section. The page's own headings keep their authored levels.
 */
export function createLlmsPageAssetRenderers(
  pages: OrderedPage[],
  { config, llms, locales }: LlmsExporter,
  renderBody: LlmsBodyRenderer
): LlmsTextAssetRenderer[] {
  const exportedLocales = new Set(locales.map(({ id }) => id))
  return pages.map(({ entry, localeId }) => {
    const folder =
      localeId != null &&
      localeId !== getDefaultLocaleId(config.i18n) &&
      exportedLocales.has(localeId)
        ? localeId
        : ""
    const index = toAbsoluteUrl(scopedFile(folder, llms.indexFileName), config)
    return {
      fileName: toPageMarkdownFileName(entry.publicPath, config.deploymentBase),
      render() {
        const title = getEntryTitle(entry)
        const description = entry.metadata.description
        const lines = [`# ${title}`, ""]
        if (description != null) {
          lines.push(description, "")
        }
        lines.push(`Source: ${toAbsolutePageUrl(entry.publicPath, config)}`, `Index: ${index}`, "")
        const content = renderBody(entry, title)
        if (content.trim() !== "") {
          lines.push(content, "")
        }
        return `${lines.join("\n").trimEnd()}\n`
      },
    }
  })
}

function createHeaderLines(
  llmsConfig: ResolvedLlmsConfig,
  config: ResolvedConfig,
  section?: string
): string[] {
  const siteTitle = llmsConfig.title ?? config.title
  const title = section == null ? siteTitle : `${siteTitle} — ${resolveSectionLabel(section)}`
  const description = llmsConfig.description ?? config.description
  const lines = [`# ${title}`, ""]

  if (description !== "") {
    lines.push(`> ${description}`, "")
  }

  return lines
}

/** One `##` list per section tab; pages outside a section folder go under "Docs". */
function appendDocsSections(
  lines: string[],
  links: LlmsLink[],
  linkUrl: (entry: RouteManifestEntry) => string
): void {
  let currentGroup: string | undefined
  for (const link of links) {
    const group = link.section ?? ""
    if (group !== currentGroup) {
      const label = link.section == null ? "Docs" : resolveSectionLabel(link.section)
      if (currentGroup != null) lines.push("")
      lines.push(`## ${label}`, "")
      currentGroup = group
    }
    const { entry } = link
    const description =
      entry.metadata.description ??
      (link.referencePages
        ? `Index of ${link.referencePages} generated reference page${link.referencePages === 1 ? "" : "s"}.`
        : undefined)
    const suffix = description == null ? "" : `: ${oneLine(description)}`
    lines.push(`- [${escapeLinkText(getEntryTitle(entry))}](${linkUrl(entry)})${suffix}`)
  }
  if (currentGroup != null) lines.push("")
}

function getEntryTitle(entry: LlmsRouteEntry): string {
  return entry.metadata.title ?? formatRouteTitle(entry.routePath)
}

function formatRouteTitle(routePath: string): string {
  return formatTitleFromName(findLastRouteSegment(routePath))
}

function findLastRouteSegment(routePath: string): string {
  const segments = routePath.split("/")
  for (let index = segments.length - 1; index >= 0; index--) {
    const segment = segments[index]
    if (segment !== "") {
      return segment
    }
  }

  return "home"
}

/** The page's HTML URL, spelled by the site's `trailingSlash` setting like the sitemap. */
function toAbsolutePageUrl(publicPath: string, config: ResolvedConfig) {
  return absoluteSiteUrl(
    spellPagePath(publicPath, config.trailingSlash, config.deploymentBase),
    config.siteUrl
  )
}
