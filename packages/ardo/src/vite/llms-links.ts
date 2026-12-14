import { prepareDocument } from "ferromark"

import { absoluteSiteUrl } from "../config/site-url"
import type { ResolvedConfig } from "../config/types"
import type { RouteManifestEntry } from "./route-manifest"

import { isAbsoluteUrl, normalizeBasePath } from "../shared/url"
import { resolveArdoHref } from "../runtime/page-context"
import { spellPagePath } from "../runtime/trailing-slash"
import {
  escapeMarkdownLinkTitle,
  findMarkdownFileLink,
  readMarkdownLinkLabel,
} from "./markdown-file-links"

const localOrigin = "https://ardo.invalid"
type LinkContext = Pick<RouteManifestEntry, "publicPath" | "routePath"> & {
  /** Markdown pages are parsed as Markdown, not MDX. Defaults to MDX. */
  format?: "md" | "mdx"
  routePaths?: ReadonlySet<string>
  routeHrefs?: ReadonlyMap<string, string>
  markdownPaths?: (publicPath: string) => string | undefined
  referenceSummary?: (href: string) => string | undefined
  filePath?: string
  findMarkdownFile?: (candidate: string) => string | undefined
}
type LinkConfig = Pick<
  ResolvedConfig,
  "base" | "deploymentBase" | "siteUrl" | "trailingSlash" | "versioning" | "i18n"
>

/** Native source spans identify links without touching code, images, or external URLs. */
export function resolveLlmsContentLinks(
  content: string,
  entry: LinkContext,
  config: LinkConfig
): string {
  const bytes = Buffer.from(content)
  const replacements = prepareDocument(content, { format: entry.format ?? "mdx" })
    .collectReferences()
    .flatMap((reference) => {
      if (reference.kind !== "link" || reference.span == null) return []
      const destination = resolveDestination(reference.destination, entry, config)
      if (destination == null) return []
      const original = bytes.subarray(reference.span.start, reference.span.end).toString()
      const label = readMarkdownLinkLabel(original)
      if (label == null) return []
      const title = reference.title == null ? "" : ` "${escapeMarkdownLinkTitle(reference.title)}"`
      const summary =
        entry.referenceSummary != null && isLoneListLink(bytes, reference.span)
          ? entry.referenceSummary(destination)
          : undefined
      const suffix = summary == null ? "" : `: ${summary}`
      return [{ ...reference.span, content: `${label}(<${destination}>${title})${suffix}` }]
    })
  let result = bytes
  for (const replacement of replacements.sort((left, right) => right.start - left.start))
    result = Buffer.concat([
      result.subarray(0, replacement.start),
      Buffer.from(replacement.content),
      result.subarray(replacement.end),
    ])
  return result.toString()
}

function isLoneListLink(bytes: Buffer, { start, end }: { start: number; end: number }): boolean {
  const startOfLine = bytes.lastIndexOf(0x0a, start - 1) + 1
  const endOfLine = bytes.indexOf(0x0a, end)
  return (
    /^\s*[-+*]\s+$/u.test(bytes.toString("utf8", startOfLine, start)) &&
    bytes.toString("utf8", end, endOfLine === -1 ? bytes.length : endOfLine).trim() === ""
  )
}

function resolveDestination(destination: string, entry: LinkContext, config: LinkConfig) {
  const publicPage = new URL(entry.publicPath, config.siteUrl || localOrigin)
  if (isAbsoluteUrl(destination)) {
    const absoluteTarget = URL.parse(destination, publicPage)
    return config.siteUrl !== "" && absoluteTarget?.origin === publicPage.origin
      ? twinUrl(absoluteTarget, entry, config)
      : undefined
  }
  const fileDestination = resolveFileDestination(destination, entry, config)
  if (fileDestination != null) return fileDestination
  const scoped = config.versioning !== false && config.versioning.directories != null
  const base = scoped
    ? config.deploymentBase
    : entry.publicPath.endsWith(entry.routePath)
      ? entry.publicPath.slice(0, -entry.routePath.length) || "/"
      : config.base
  const firstSegment = destination.startsWith("/") ? destination.split(/[/?#]/u)[1] : undefined
  const explicitLocale =
    config.i18n !== false && config.i18n.locales.some((locale) => locale.id === firstSegment)
  const page = {
    base: explicitLocale && !scoped ? config.base : base,
    path: entry.routePath,
    routeHrefs: entry.routeHrefs,
    trailingSlash: config.trailingSlash,
  }
  const mounted = isMountedPath(destination, config)
  const href = mounted ? destination : resolveArdoHref(destination, page, entry.routePaths)
  const target = new URL(href, publicPage)
  return (
    twinUrl(target, entry, config) ??
    (config.siteUrl === "" ? target.pathname + target.search + target.hash : target.href)
  )
}

function resolveFileDestination(destination: string, entry: LinkContext, config: LinkConfig) {
  if (entry.filePath == null) return
  const fileLink = findMarkdownFileLink(destination, entry.filePath, (candidate) =>
    entry.findMarkdownFile?.(candidate)
  )
  if (fileLink?.target == null) return
  const pathname =
    entry.markdownPaths?.(fileLink.target) ??
    spellPagePath(fileLink.target, config.trailingSlash ?? true, config.deploymentBase)
  return absoluteSiteUrl(`${pathname}${fileLink.suffix}`, config.siteUrl)
}

function twinUrl(target: URL, entry: LinkContext, config: LinkConfig): string | undefined {
  const twin = entry.markdownPaths?.(target.pathname)
  if (twin != null) return absoluteSiteUrl(twin + target.search + target.hash, config.siteUrl)
}

function isMountedPath(destination: string, config: LinkConfig): boolean {
  if (!destination.startsWith("/")) return false
  const pathname = destination.split(/[?#]/u)[0]
  const bases = [
    config.base,
    config.deploymentBase,
    ...(config.versioning === false
      ? []
      : config.versioning.versions.map((version) => version.path)),
  ]
  return bases.some((base) => {
    const prefix = normalizeBasePath(base)
    return prefix !== "/" && (pathname === prefix.slice(0, -1) || pathname.startsWith(prefix))
  })
}
