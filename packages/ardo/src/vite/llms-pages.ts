import path from "node:path"
import { assertRouteSegments } from "./path-utils"
import type { ResolvedConfig } from "../config/types"
import type { RouteManifestEntry } from "./route-manifest"

import type { ContentRouteLookup } from "./content-sources"
import { createMarkdownFileLookup } from "./markdown-file-links"
import { resolveLlmsContentLinks } from "./llms-links"
import { stripMdxSyntaxOutsideCodeFences } from "./llms-mdx-strip"

type RenderedPage = { title: string; markdown: string }

/** Pages' Markdown before link resolution, which renderers for other deployment bases reuse. */
export type LlmsStrippedPages = Map<RouteManifestEntry, RenderedPage>

/** Renders a page's cleaned Markdown body, once per page and title. */
export type LlmsBodyRenderer = (entry: RouteManifestEntry, title: string) => string

/**
 * Renders each page's cleaned Markdown body. `llms-full.txt` and the per-page files share it,
 * so both carry the same content. Headings keep their authored levels; each caller shifts its own.
 * Renderers for the same entries and Markdown options can share `stripped`, the pages' Markdown
 * before their links are resolved for a deployment base.
 */
export function createLlmsBodyRenderer(
  entries: RouteManifestEntry[],
  config: ResolvedConfig,
  {
    stripped = new Map(),
    contentRoutes,
  }: { stripped?: LlmsStrippedPages; contentRoutes?: ContentRouteLookup } = {}
): LlmsBodyRenderer {
  const markdownFiles = new Map(
    entries
      .filter((entry) => entry.source === "markdown" && !entry.routePath.includes(":"))
      .map((entry) => [path.resolve(entry.filePath), entry.publicPath])
  )
  const routePaths = collectRoutePaths(entries)
  const routeHrefs = createLlmsRouteHrefs(entries, config)
  const rendered = new Map<RouteManifestEntry, RenderedPage>()
  const strip = (entry: RouteManifestEntry, title: string) => {
    const cached = stripped.get(entry)
    if (cached?.title === title) return cached.markdown
    // A Markdown page is not MDX: a line starting with "export" is prose there.
    const format = entry.filePath.endsWith(".mdx") ? "mdx" : "md"
    const markdown = stripMdxSyntaxOutsideCodeFences(entry.content, title, {
      format,
      markdown: config.markdown,
    })
    stripped.set(entry, { title, markdown })
    return markdown
  }
  const render: LlmsBodyRenderer = (entry, title) => {
    const cached = rendered.get(entry)
    if (cached?.title === title) return cached.markdown
    // Rewrite projected Markdown as Markdown: angle-wrapped local URLs are not MDX JSX.
    const body = resolveLlmsContentLinks(
      strip(entry, title),
      {
        ...entry,
        filePath: contentRoutes?.authoredFile(entry.filePath) ?? entry.filePath,
        findMarkdownFile: createMarkdownFileLookup(entry.filePath, contentRoutes, (file) =>
          markdownFiles.get(file)
        ),
        routePaths,
        routeHrefs: routeHrefs(entry),
        format: "md",
      },
      config
    )
    // Removing the title heading and MDX syntax leaves runs of blank lines behind.
    const markdown = collapseBlankLines(body).replace(/^(?:[ \t]*\r?\n)+/u, "")
    rendered.set(entry, { title, markdown })
    return markdown
  }
  return render
}

const FENCE = /^ {0,3}(`{3,}|~{3,})/u

/** Keep at most one blank line between blocks, leaving fenced code untouched. */
function collapseBlankLines(markdown: string): string {
  const output: string[] = []
  let fence: string | undefined
  for (const line of markdown.split("\n")) {
    const marker = FENCE.exec(line)?.[1]
    if (fence == null && marker != null) {
      fence = marker
    } else if (fence != null && marker?.[0] === fence[0] && marker.length >= fence.length) {
      fence = undefined
    } else if (fence == null && line.trim() === "" && output.at(-1)?.trim() === "") {
      continue
    }
    output.push(line)
  }
  return output.join("\n")
}

/**
 * The URL path of a page's Markdown file, following the llmstxt.org convention: the page URL
 * with `.md` appended. A directory root (`/`, `/v6/`, `/v6/de/`) names `index.md` inside it.
 */
export function toPageMarkdownPath(publicPath: string): string {
  return publicPath.endsWith("/") ? `${publicPath}index.md` : `${publicPath}.md`
}

/** The page's Markdown file, relative to the deployment output root. */
export function toPageMarkdownFileName(publicPath: string, deploymentBase: string): string {
  const markdownPath = toPageMarkdownPath(publicPath)
  const file = markdownPath.startsWith(deploymentBase)
    ? markdownPath.slice(deploymentBase.length)
    : markdownPath.replace(/^\/+/u, "")
  assertRouteSegments(file)
  return file
}

function collectRoutePaths(entries: RouteManifestEntry[]): ReadonlySet<string> {
  return new Set(
    entries.flatMap((entry) => [
      entry.routePath,
      ...(entry.sourceLocaleId == null
        ? []
        : [`/${entry.sourceLocaleId}${entry.routePath === "/" ? "" : entry.routePath}`]),
    ])
  )
}

/** Each page's public URLs by route path; pages of one locale share one map. */
function createLlmsRouteHrefs(
  entries: RouteManifestEntry[],
  config: ResolvedConfig
): (entry: RouteManifestEntry) => ReadonlyMap<string, string> | undefined {
  const scoped = config.versioning !== false && config.versioning.directories != null
  const byLocale = new Map<string | undefined, ReadonlyMap<string, string>>()
  return (entry) => {
    if (!scoped) return
    const localeId = entry.identity.localeId
    let hrefs = byLocale.get(localeId)
    if (hrefs == null) {
      hrefs = llmsRouteHrefs(entries, localeId)
      byLocale.set(localeId, hrefs)
    }
    return hrefs
  }
}

function llmsRouteHrefs(
  entries: RouteManifestEntry[],
  localeId: string | undefined
): ReadonlyMap<string, string> {
  const hrefs = new Map<string, string>()
  for (const target of entries) {
    if (target.sourceLocaleId != null)
      hrefs.set(
        `/${target.sourceLocaleId}${target.routePath === "/" ? "" : target.routePath}`,
        target.publicPath
      )
    if (target.identity.localeId === localeId) hrefs.set(target.routePath, target.publicPath)
  }
  return hrefs
}
