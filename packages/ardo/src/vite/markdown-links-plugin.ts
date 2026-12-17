import { readFileSync, statSync } from "node:fs"
import path from "node:path"
import type { Plugin, Rolldown } from "vite"
import type { DocumentReference } from "ferromark"
import { MagicString } from "magic-string"

import type { ResolvedConfig } from "../config/types"
import { prepareNativeMarkdown, type NativeMarkdownFormat } from "../markdown/native-metadata"
import { absoluteSiteUrl } from "../config/site-url"
import { isPathInsideDirectory, normalizePath } from "./path-utils"
import { isIgnoredRouteFile } from "./routes-core"
import { isInsideLinkedDirectory } from "./route-directories"
import { createSourcePositions, type SourcePositions } from "./source-positions"
import {
  createRouteManifestOptions,
  isDynamicRoutePath,
  resolveRouteFileIdentity,
} from "./route-manifest"
import {
  createContentRouteLookup,
  type ContentRouteLookup,
  type ContentSourceMapping,
} from "./content-sources"
import {
  createMarkdownFileLookup,
  findMarkdownFileLink,
  markdownLinkEdit,
} from "./markdown-file-links"

export type AuthoredMarkdownReference = {
  destination: string
  renderedDestination: string
  origin: string
  /** Project-relative name of the authored file, when the coordinates refer to it. */
  sourceFile?: string
  line: number
  column: number
  /** A source file link with no route, even if a public asset has the same URL. */
  unresolvedFile?: boolean
  /** JSX attributes already contain the rendered URL and do not pass through SmartLink. */
  authoredJsx?: boolean
}

export type MarkdownLinkState = {
  /** Vite's command: `build` for production, `serve` for development. */
  command?: "build" | "serve"
  resolvedConfig?: ResolvedConfig
  routesDir: string
  markdownLinks?: Map<string, AuthoredMarkdownReference[]>
  contentRoutes?: ContentRouteLookup
}

/** Rewrite source links before compilation so downstream plugins receive an ordinary page link. */
export function createMarkdownLinksPlugin(
  state: MarkdownLinkState,
  content: ContentSourceMapping[]
): Plugin {
  return {
    name: "ardo:markdown-file-links",
    enforce: "pre",
    configResolved(config) {
      if (content.length > 0) {
        state.contentRoutes = createContentRouteLookup({
          root: config.root,
          routesDir: state.routesDir,
          sources: content,
        })
      }
    },
    transform(source, id) {
      const config = state.resolvedConfig
      const format = getRouteFormat(id, state.routesDir)
      if (config == null || format == null) return
      const shouldCheck = config.linkCheck.enabled !== false
      // Pages without file links only need analysis when a subsequent build checks the site.
      if ((!shouldCheck || state.command !== "build") && !source.includes("[")) return
      const authoredFile = state.contentRoutes?.authoredFile(id)
      const { edited, authored } = rewriteFileLinks({
        file: authoredFile ?? id,
        canonicalFile: shouldCheck ? authoredFile : undefined,
        root: config.root,
        source,
        format,
        markdown: config.markdown,
        findCandidate: createMarkdownFileLookup(id, state.contentRoutes, (candidate) => {
          if (getRouteFormat(candidate, state.routesDir) == null) return
          if (state.command === "serve") this.addWatchFile(candidate)
          return staticFileRoute(candidate, state.routesDir, config)
        }),
      })
      if (shouldCheck && state.command === "serve") {
        reportUnresolvedFiles(this, { id, root: config.root, authored })
      }
      if (shouldCheck && state.command === "build") {
        state.markdownLinks ??= new Map()
        state.markdownLinks.set(normalizePath(id), authored)
      }
      if (edited.hasChanged())
        return {
          code: edited.toString(),
          map: edited.generateMap({ hires: true, source: id, includeContent: true }),
        }
    },
  }
}

function reportUnresolvedFiles(
  context: Pick<Rolldown.PluginContext, "warn">,
  { id, root, authored }: { id: string; root: string; authored: AuthoredMarkdownReference[] }
) {
  for (const reference of authored) {
    if (!reference.unresolvedFile) continue
    const file = reference.sourceFile == null ? id : path.resolve(root, reference.sourceFile)
    context.warn({
      id: file,
      loc: { file, line: reference.line, column: reference.column - 1 },
      message: `unresolved Markdown file link ${reference.destination}`,
    })
  }
}

function getRouteFormat(file: string, routesDir: string): NativeMarkdownFormat | undefined {
  if (
    file.includes("?") ||
    !isPathInsideDirectory(file, routesDir) ||
    isIgnoredRouteFile(path.basename(file))
  )
    return
  if (file.endsWith(".mdx")) return "mdx"
  if (file.endsWith(".md")) return "md"
}

function rewriteFileLinks(input: {
  file: string
  canonicalFile?: string
  root: string
  source: string
  format: NativeMarkdownFormat
  markdown: ResolvedConfig["markdown"]
  findCandidate: (candidate: string) => string | undefined
}) {
  const { prepared } = prepareNativeMarkdown(input.source, input.format, {
    ...input.markdown,
    trackReferences: true,
    file: input.file,
  })
  const bytes = Buffer.from(input.source)
  const edited = new MagicString(input.source)
  const locate = locateAuthoredSource(input, prepared.metadata.frontMatterSpan?.end)
  const authored: AuthoredMarkdownReference[] = []
  for (const reference of prepared.collectReferences()) {
    const span = reference.span
    const origin = referenceOrigin(reference)
    if (span == null || origin == null) continue
    const fileLink =
      reference.kind === "link"
        ? findMarkdownFileLink(reference.destination, input.file, input.findCandidate)
        : undefined
    const href = fileLink?.target == null ? undefined : `${fileLink.target}${fileLink.suffix}`
    const { offset, position } = locate(span.start)
    applyLinkEdit(edited, {
      source: bytes.subarray(span.start, span.end),
      offset,
      reference,
      href,
    })
    authored.push({
      ...position,
      destination: reference.destination,
      renderedDestination: href ?? reference.destination,
      origin,
      unresolvedFile: fileLink != null && fileLink.target == null,
      authoredJsx: reference.kind === "mdxAttribute",
    })
  }
  return { edited, authored }
}

type AuthoredLocation = {
  /** String offset of the byte offset in the transformed source. */
  offset: number
  position: Pick<AuthoredMarkdownReference, "line" | "column" | "sourceFile">
}

/**
 * Locate byte offsets of the transformed source. Materialization replaces frontmatter, so only
 * coordinates in an unchanged body carry over to the authored file.
 */
function locateAuthoredSource(
  input: { source: string; canonicalFile?: string; root: string },
  frontMatterEnd: number | undefined
): (byteOffset: number) => AuthoredLocation {
  const positions = createSourcePositions(input.source)
  const authored = authoredPosition(input, positions, frontMatterEnd)
  return (byteOffset) => {
    const offset = positions.charOffset(byteOffset)
    return { offset, position: authored(offset) }
  }
}

function authoredPosition(
  input: { source: string; canonicalFile?: string; root: string },
  positions: SourcePositions,
  frontMatterEnd: number | undefined
): (offset: number) => AuthoredLocation["position"] {
  const { source, canonicalFile, root } = input
  if (canonicalFile == null) return positions.position
  let original: string
  try {
    original = readFileSync(canonicalFile, "utf8")
  } catch {
    return positions.position
  }
  const body = Buffer.from(source)
    .toString("utf8", frontMatterEnd ?? 0)
    .trimStart()
  if (!original.endsWith(body)) return positions.position
  const generatedStart = source.length - body.length
  const originalStart = original.length - body.length
  const originalPositions = createSourcePositions(original)
  const sourceFile = normalizePath(path.relative(root, canonicalFile))
  return (offset) =>
    offset < generatedStart
      ? positions.position(offset)
      : {
          ...originalPositions.position(originalStart + offset - generatedStart),
          sourceFile,
        }
}

function applyLinkEdit(
  edited: MagicString,
  input: {
    source: Buffer
    offset: number
    reference: DocumentReference
    href: string | undefined
  }
) {
  const { source, offset, reference, href } = input
  if (href == null) return
  const edit = markdownLinkEdit(source.toString("utf8"), reference, href)
  if (edit == null) return
  // MagicString cannot update an empty range, which is the case for shortcut links.
  if (edit.start === edit.end) edited.appendLeft(offset + edit.start, edit.replacement)
  else edited.update(offset + edit.start, offset + edit.end, edit.replacement)
}

function staticFileRoute(filePath: string, routesDir: string, config: ResolvedConfig) {
  if (statSync(filePath, { throwIfNoEntry: false })?.isFile() !== true) return
  // Route scans skip linked folders, so their files have no page to link to.
  if (isInsideLinkedDirectory(filePath, routesDir)) return
  const { identity, localeId } = resolveRouteFileIdentity({
    extension: filePath.endsWith(".mdx") ? ".mdx" : ".md",
    filePath,
    options: createRouteManifestOptions(config),
    routesDir,
  })
  if (isDynamicRoutePath(identity.routePath)) return
  const pathname = localeId == null ? identity.routePath : `/${localeId}${identity.routePath}`
  return absoluteSiteUrl(pathname.endsWith("/") ? pathname : `${pathname}/`, "")
}

function referenceOrigin(reference: DocumentReference) {
  if (reference.kind === "link" || reference.kind === "autolink") return "a[href]"
  if (reference.kind === "image") return "img[src]"
  if (reference.element != null && reference.attribute != null) {
    return `${reference.element.toLowerCase()}[${reference.attribute}]`
  }
}
