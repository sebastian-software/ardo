import { foldCase } from "../shared/case-fold"
import { trimSlashes } from "../shared/url"
import { assertRouteSegments } from "./path-utils"
import type { Logger } from "vite"

import { check } from "ferrolink"
import { formatSiteLinkIssues, type LinkCheckSources } from "./link-check-sources"

import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmdirSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"

import type { ArdoRenderOptions, ArdoRenderResult } from "../entries/server"
import type { DocumentationVersioningConfig, LinkCheckConfig } from "../config/types"

import { type SnapshotBuild, writeSnapshotBuild } from "./snapshot-build"
import { readGeneratedSidebarSectionKey } from "./generated-sidebar-modules"

type ManifestChunk = {
  assets?: string[]
  css?: string[]
  file: string
  imports?: string[]
  isDynamicEntry?: boolean
  isEntry?: boolean
}

type ServerEntry = {
  routes: Array<{ id: string; path: string }>
  getStaticPaths: () => string[]
  renderPage: (path: string, options: ArdoRenderOptions) => Promise<ArdoRenderResult>
}

const MANIFEST_FILE = ".vite/manifest.json"
const RENDER_CONCURRENCY = 8

/**
 * Map a route to the client entry, stylesheets, and chunks its page needs, including the chunks of
 * the generated sidebars it rendered. When the build emits the page as its own dynamic-entry
 * chunk, the result also names it as `page`.
 */
export function createAssetResolver(
  manifest: Record<string, ManifestChunk>,
  base: string
): ArdoRenderOptions["assets"] {
  const entryKey = Object.keys(manifest).find((key) => manifest[key]?.isEntry === true)
  const entryChunk = entryKey == null ? undefined : manifest[entryKey]
  if (entryKey == null || entryChunk == null) {
    throw new Error("[ardo] The client build has no entry chunk.")
  }
  const shared = collectChunks(manifest, [entryKey])
  const url = (file: string) => `${base}${file}`
  // Each section's generated sidebar is a dynamic entry of its own.
  const sidebarChunks = new Map<string, string>()
  for (const key of Object.keys(manifest)) {
    const section = readGeneratedSidebarSectionKey(key)
    if (section != null) sidebarChunks.set(section, key)
  }

  return (routeId, sidebars = []) => {
    const keys = [
      ...(routeId == null ? [] : [routeId]),
      ...sidebars.flatMap((section) => sidebarChunks.get(section) ?? []),
    ]
    const page = collectChunks(manifest, keys, shared.visited)
    // Only a dynamic entry's chunk is the page's own, with its original export
    // names. Any other route is loaded through the client's loader table.
    const pageChunk = routeId == null ? undefined : manifest[routeId]
    return {
      entry: url(entryChunk.file),
      modulePreloads: [...shared.files, ...page.files]
        .filter((file) => file !== entryChunk.file)
        .map((file) => url(file)),
      ...(pageChunk?.isDynamicEntry === true && pageChunk.file !== entryChunk.file
        ? { page: url(pageChunk.file) }
        : {}),
      stylesheets: [...shared.css, ...page.css].map((file) => url(file)),
    }
  }
}

function collectChunks(
  manifest: Record<string, ManifestChunk>,
  keys: string[],
  skip: ReadonlySet<string> = new Set()
): { assets: Set<string>; css: Set<string>; files: Set<string>; visited: Set<string> } {
  const assets = new Set<string>()
  const css = new Set<string>()
  const files = new Set<string>()
  const visited = new Set<string>()
  const pending = [...keys]
  for (let key = pending.pop(); key != null; key = pending.pop()) {
    const chunk = manifest[key]
    if (chunk == null || visited.has(key) || skip.has(key)) continue
    visited.add(key)
    files.add(chunk.file)
    for (const file of chunk.css ?? []) css.add(file)
    for (const file of chunk.assets ?? []) assets.add(file)
    pending.push(...(chunk.imports ?? []))
  }
  return { assets, css, files, visited }
}

/** Where pages live inside the client directory: the base path below the deployment root. */
export function resolvePageDirectory(clientDir: string, base: string, deploymentBase: string) {
  const relative = trimSlashes(base).slice(trimSlashes(deploymentBase).length)
  return path.join(clientDir, trimSlashes(relative))
}

/** HTML file of a page path inside the page directory. */
export function toHtmlFile(pagePath: string): string {
  const trimmed = trimSlashes(pagePath)
  if (trimmed === "") return "index.html"
  assertRouteSegments(trimmed)
  return `${trimmed}/index.html`
}

/**
 * Every static path once per output file. Paths that differ only in letter case would overwrite
 * each other on case-insensitive file systems and hosts, so they are rejected on every OS.
 */
export function uniquePrerenderPaths(server: Pick<ServerEntry, "getStaticPaths" | "routes">) {
  const paths = server.getStaticPaths()
  const pathsByFile = new Map<string, string>()
  for (const pagePath of paths) {
    const file = toHtmlFile(pagePath)
    const key = foldCase(file)
    const other = pathsByFile.get(key)
    if (other != null) {
      const source = (routePath: string) => {
        const id = server.routes.find((route) => route.path === routePath)?.id
        return id == null ? routePath : `${routePath} (${id})`
      }
      throw new Error(
        `[ardo] Duplicate prerender output ${file}: ${source(other)} and ${source(pagePath)} write the same file. Rename one so their URLs differ by more than letter case.`
      )
    }
    pathsByFile.set(key, pagePath)
  }
  return paths
}

/**
 * Render every static route of the built site into HTML files. Assets move
 * below the base path first, so the output mirrors the deployed URL space.
 */
export async function prerenderSite(options: {
  /** The client build's `build.assetsDir`; `assets` when unset. */
  assetsDir?: string
  base: string
  clientDir: string
  deploymentBase: string
  logger: Logger
  /**
   * Prepared image files, relative to the client directory. Their URLs use the deployment base,
   * so they stay at the deployment root when the version's assets move below it.
   */
  rootAssets?: string[]
  serverEntry: string
  snapshot?: SnapshotBuild
}): Promise<number> {
  const { base, clientDir, logger } = options
  const manifestPath = path.join(clientDir, MANIFEST_FILE)
  // Vite writes this file in the documented manifest shape.
  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as Record<string, ManifestChunk>
  const assets = createAssetResolver(manifest, base)
  const pageDir = resolvePageDirectory(clientDir, base, options.deploymentBase)
  moveAssets(clientDir, pageDir, options)

  const server = await importBuiltServer(options.serverEntry)
  const paths = uniquePrerenderPaths(server)
  const write = async (pagePath: string, notFound = false) => {
    const result = await prerenderPage(server, pagePath, { assets, base, notFound })
    const file = path.join(pageDir, notFound ? "404.html" : toHtmlFile(pagePath))
    mkdirSync(path.dirname(file), { recursive: true })
    writeFileSync(file, result.html)
    if (notFound && pageDir !== clientDir && !existsSync(path.join(clientDir, "404.html"))) {
      // Static hosts such as GitHub Pages use the deployment-root fallback for every missing URL.
      writeFileSync(path.join(clientDir, "404.html"), result.html)
    }
  }

  await writePages(paths, write)
  recordSnapshot(options, pageDir === clientDir ? manifest : undefined)
  rmSync(path.dirname(manifestPath), { recursive: true, force: true })
  logger.info(`[ardo] Prerendered ${count(paths.length, "page")}`)
  return paths.length
}

async function writePages(
  paths: string[],
  write: (pagePath: string, notFound?: boolean) => Promise<void>
): Promise<void> {
  for (let index = 0; index < paths.length; index += RENDER_CONCURRENCY) {
    await Promise.all(paths.slice(index, index + RENDER_CONCURRENCY).map(async (p) => write(p)))
  }
  await write("/404", true)
}

function recordSnapshot(
  { snapshot, rootAssets = [] }: { snapshot?: SnapshotBuild; rootAssets?: string[] },
  manifest: Record<string, ManifestChunk> | undefined
): void {
  if (snapshot == null) return
  const entries = Object.keys(manifest ?? {}).filter(
    (key) => manifest?.[key]?.isEntry === true || manifest?.[key]?.isDynamicEntry === true
  )
  const chunks = collectChunks(manifest ?? {}, entries)
  writeSnapshotBuild(snapshot, rootAssets, [...chunks.files, ...chunks.css, ...chunks.assets])
}

/** The built SSR module uses the same component map and authored imports as production. */
export async function importBuiltServer(entry: string): Promise<ServerEntry> {
  // The server build is plain ESM that Vite just wrote.
  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
  return (await import(pathToFileURL(entry).href)) as ServerEntry
}

export class PrerenderError extends Error {
  readonly file: string | undefined

  constructor(routePath: string, file: string | undefined, cause: unknown) {
    const reason = cause instanceof Error ? cause.message : String(cause)
    super(
      `[ardo] Could not prerender "${routePath}"${file == null ? "" : ` (${file})`}: ${reason}`,
      { cause }
    )
    this.file = file
  }
}

export async function prerenderPage(
  server: ServerEntry,
  pagePath: string,
  options: ArdoRenderOptions
) {
  try {
    const result = await server.renderPage(pagePath, options)
    if (options.notFound !== true && (result.status < 200 || result.status >= 300)) {
      throw new Error(`Renderer returned HTTP ${result.status}.`)
    }
    return result
  } catch (error) {
    const file =
      options.notFound === true
        ? undefined
        : server.routes.find((route) => route.path === pagePath)?.id
    throw new PrerenderError(pagePath, file, error)
  }
}

/**
 * Check every internal link, asset, and `#fragment` in the written site with
 * ferrolink, including the redirect and version files at its root. Throws
 * when `level` is `error`.
 */
export async function checkSiteLinks(options: {
  deploymentBase: string
  clientDir: string
  linkCheck: LinkCheckConfig
  logger: Logger
  siteUrl?: string
  versioning?: DocumentationVersioningConfig | false
  sources?: LinkCheckSources
}): Promise<void> {
  const { linkCheck, logger } = options
  if (linkCheck.enabled === false) return
  const assumePresent = [...archivedVersionGlobs(options.versioning), ...(linkCheck.exclude ?? [])]
  const report = await check({
    root: options.clientDir,
    basePath: options.deploymentBase,
    anchors: linkCheck.checkAnchors !== false,
    assumePresent,
    ...(options.siteUrl == null ? {} : { siteUrl: options.siteUrl }),
  })
  const { pages, internalLinks } = report.summary
  const checked = `${count(internalLinks, "internal link")} in ${count(pages, "page")}`
  const findings = formatSiteLinkIssues(report.issues, options.sources, {
    assumePresent,
    base: options.deploymentBase,
  })
  if (findings.length === 0) {
    logger.info(`[ardo] Checked ${checked}`)
    return
  }
  const message = `[ardo] ${findings.length} broken internal link${findings.length === 1 ? "" : "s"} in build output (${checked}):\n${findings.join("\n")}`
  const ci = process.env.CI
  const level = linkCheck.level ?? (ci && ci !== "false" && ci !== "0" ? "error" : "warn")
  if (level === "error") throw new Error(message)
  logger.warn(message)
}

/** A build holds only the current version; the others are deployed on their own. */
function archivedVersionGlobs(versioning: DocumentationVersioningConfig | false | undefined) {
  if (versioning == null || versioning === false) return []
  return versioning.versions
    .filter((version) => version.id !== versioning.current)
    .map((version) => `${version.path}**`)
}

function moveAssets(
  clientDir: string,
  pageDir: string,
  options: { assetsDir?: string; rootAssets?: Iterable<string> }
): void {
  const assetsDir = options.assetsDir ?? "assets"
  const relative = trimSlashes(path.posix.normalize(assetsDir.replaceAll("\\", "/")))
  // An empty assetsDir writes assets into the client root itself, which cannot move below it.
  if (relative === "" || relative === ".") return
  const source = path.join(clientDir, relative)
  if (pageDir === clientDir || !existsSync(source)) return
  const target = path.join(pageDir, relative)
  mkdirSync(path.dirname(target), { recursive: true })
  if (existsSync(target)) {
    // With emptyOutDir disabled, retain files already in the version's asset directory.
    cpSync(source, target, { recursive: true })
    rmSync(source, { recursive: true, force: true })
  } else renameSync(source, target)
  keepAtDeploymentRoot(clientDir, pageDir, options.rootAssets ?? [])
}

/** Return files that moved with the asset directory to the deployment root their URLs name. */
function keepAtDeploymentRoot(clientDir: string, pageDir: string, files: Iterable<string>): void {
  for (const fileName of files) {
    const moved = path.join(pageDir, fileName)
    const original = path.join(clientDir, fileName)
    if (!existsSync(moved) || existsSync(original)) continue
    mkdirSync(path.dirname(original), { recursive: true })
    renameSync(moved, original)
    removeEmptyDirectories(path.dirname(moved), pageDir)
  }
}

function removeEmptyDirectories(directory: string, stop: string): void {
  for (
    let current = directory;
    current.startsWith(`${stop}${path.sep}`);
    current = path.dirname(current)
  ) {
    if (readdirSync(current).length > 0) return
    rmdirSync(current)
  }
}

function count(value: number, noun: string): string {
  return `${value} ${noun}${value === 1 ? "" : "s"}`
}
