import type { DocumentationLocale, LlmsConfig, ResolvedConfig } from "../config/types"
import { getDefaultLocaleId } from "../config/i18n"
import type { ContentRouteLookup } from "./content-sources"
import type { LlmsBodyRenderer, LlmsStrippedPages } from "./llms-pages"

import { getCurrentVersion } from "../config/versioning"
import { trimSlashes } from "../shared/url"
import { scopedFile } from "./llms-output-links"
import { createLlmsBodyRenderer, hasPageMarkdownFiles, isLlmsPage } from "./llms-pages"
import { sharedReferenceLookup } from "./llms-reference"
import { createLlmsPageAssetRenderers, renderFull, renderIndex } from "./llms-render"
import { type ReadingOrderEntry, sortByReadingOrder } from "./reading-order"
import type { RouteManifestEntry } from "./route-manifest"

export type LlmsRouteEntry = { source: "markdown" } & RouteManifestEntry

export type LlmsTextOptions = {
  /**
   * Folders of generated reference pages, relative to the routes directory.
   * `llms.txt` links each one's index instead of every page.
   */
  referenceDirs?: readonly string[]
  contentRoutes?: ContentRouteLookup
  /** The build actually emitted the Agent Skills index. */
  skillsIndexPublished?: boolean
  /** URL of the published OpenAPI spec at the deployment root. */
  openApiSpecUrl?: string
  /** In dev, render only the file named by the request. */
  requestedFileName?: string
}

export type ResolvedLlmsConfig = LlmsConfig &
  Required<Pick<LlmsConfig, "fullFileName" | "includeFull" | "indexFileName" | "pages">>

export type LlmsTextAsset = { fileName: string; source: string }
export type LlmsTextAssetRenderer = { fileName: string; render: () => string }
export type OrderedPage = ReadingOrderEntry<LlmsRouteEntry>

export type LlmsScope = {
  /** Directory for this export, relative to the version or deployment base. */
  folder: string
  localeId?: string
  pages: OrderedPage[]
  sections?: Map<string, OrderedPage[]>
  sharedReference?: boolean
  section?: string
}

export type LlmsExporter = {
  config: ResolvedConfig
  llms: ResolvedLlmsConfig
  locales: DocumentationLocale[]
  options: LlmsTextOptions
}

export function generateLlmsTxt(
  entries: RouteManifestEntry[],
  config: ResolvedConfig,
  options: LlmsTextOptions = {}
): string {
  const exporter = createLlmsExporter(config, options)
  return renderIndex(createRootScope(getLlmsEntries(entries, config), exporter), exporter)
}

export function generateLlmsFullTxt(
  entries: RouteManifestEntry[],
  config: ResolvedConfig,
  /** A renderer for these entries and config, shared with the per-page files. */
  renderBody: LlmsBodyRenderer = createLlmsBodyRenderer(entries, config)
): string {
  const exporter = createLlmsExporter(config, {})
  return renderFull(
    createRootScope(getLlmsEntries(entries, config), exporter),
    exporter,
    renderBody
  )
}

export function getLlmsAssetNames(config: ResolvedConfig) {
  const llmsConfig = resolveLlmsConfig(config)
  return {
    fullFileName: llmsConfig.fullFileName,
    includeFull: llmsConfig.includeFull,
    indexFileName: llmsConfig.indexFileName,
  }
}

export function createLlmsTextAssets(
  entries: RouteManifestEntry[],
  config: ResolvedConfig,
  options: LlmsTextOptions = {}
): LlmsTextAsset[] {
  const exporter = createLlmsExporter(config, options)
  const pages = getLlmsEntries(entries, config)
  const scopes = createLlmsScopes(pages, exporter)
  // Each page's body is rendered once per scope base, sharing stripped Markdown across bases.
  const stripped: LlmsStrippedPages = new Map()
  const renderBody = createLlmsBodyRenderer(entries, config, { ...options, stripped })
  const assets = createScopedLlmsAssets(scopes, exporter, renderBody)

  // Page files sit at their own URLs, so versioned indexes link to the same files.
  if (hasPageMarkdownFiles(config)) {
    assets.push(...createLlmsPageAssetRenderers(pages, exporter, renderBody))
  }

  assets.push(...createVersionedAssets(scopes, exporter, { entries, stripped }))
  assertUniqueLlmsAssets(assets)
  return assets.flatMap(({ fileName, render }) =>
    options.requestedFileName == null || options.requestedFileName === fileName
      ? [{ fileName, source: render() }]
      : []
  )
}

function createVersionedAssets(
  scopes: LlmsScope[],
  { config, ...exporter }: LlmsExporter,
  { entries, stripped }: { entries: RouteManifestEntry[]; stripped: LlmsStrippedPages }
): LlmsTextAssetRenderer[] {
  const version = config.versioning === false ? undefined : getCurrentVersion(config.versioning)
  const versionFolder = version?.path.slice(config.deploymentBase.length, -1)
  if (!version || !versionFolder) return []

  const versionedConfig = { ...config, deploymentBase: version.path }
  const assets = createScopedLlmsAssets(
    scopes,
    { ...exporter, config: versionedConfig },
    createLlmsBodyRenderer(entries, versionedConfig, { ...exporter.options, stripped })
  )
  return assets.map(({ fileName, render }) => ({
    fileName: `${versionFolder}/${fileName}`,
    render,
  }))
}

function assertUniqueLlmsAssets(assets: LlmsTextAssetRenderer[]) {
  const written = new Set<string>()
  for (const { fileName } of assets) {
    if (written.has(fileName)) {
      throw new Error(
        `[ardo] Markdown exports would both write "${fileName}". Check seo.llms filenames and section, locale, and version paths.`
      )
    }
    written.add(fileName)
  }
}

function createScopedLlmsAssets(
  scopes: LlmsScope[],
  exporter: LlmsExporter,
  renderBody: LlmsBodyRenderer
): LlmsTextAssetRenderer[] {
  const { llms } = exporter
  const assets: LlmsTextAssetRenderer[] = []
  for (const scope of scopes) {
    assets.push({
      fileName: scopedFile(scope.folder, llms.indexFileName),
      render: () => renderIndex(scope, exporter),
    })
    if (!llms.includeFull) continue
    assets.push({
      fileName: scopedFile(scope.folder, llms.fullFileName),
      render: () => renderFull(scope, exporter, renderBody),
    })
    for (const [section, pages] of scope.sections ?? []) {
      assets.push({
        fileName: scopedFile(scopedFile(scope.folder, section), llms.fullFileName),
        render: () => renderFull({ ...scope, pages, section }, exporter, renderBody),
      })
    }
  }
  return assets
}

function createLlmsExporter(config: ResolvedConfig, options: LlmsTextOptions): LlmsExporter {
  const llms = resolveLlmsConfig(config)
  const locales =
    config.i18n === false
      ? []
      : config.i18n.locales.filter((locale) => llms.locales?.includes(locale.id) ?? true)

  return { config, llms, locales, options }
}

function createRootScope(pages: OrderedPage[], { config, llms }: LlmsExporter): LlmsScope {
  const localeId = getDefaultLocaleId(config.i18n)
  const selected = pages.filter((page) => page.localeId === localeId)
  return {
    folder: "",
    localeId,
    pages: selected,
    sections: sectionExports(selected, llms.sections),
  }
}

function createLlmsScopes(pages: OrderedPage[], exporter: LlmsExporter): LlmsScope[] {
  const root = createRootScope(pages, exporter)
  const isSharedReference = sharedReferenceLookup(root, exporter.options.referenceDirs)
  const scopes = [root]
  for (const { id } of exporter.locales) {
    if (id === root.localeId) {
      scopes.push({ ...root, folder: id })
      continue
    }
    const localized = pages.filter((page) => page.localeId === id)
    // Only collapse identical generated pages. A translated reference or a locale-only route
    // remains in that locale's index and full-text export.
    const distinct = localized.filter(({ entry }) => !isSharedReference(entry, id))
    scopes.push({
      folder: id,
      localeId: id,
      pages: distinct,
      sections: sectionExports(distinct, exporter.llms.sections),
      sharedReference: distinct.length < localized.length,
    })
  }
  return scopes
}

/** Sections are selected by their first route segment, including a section's landing page. */
function sectionExports(pages: OrderedPage[], sections: string[] = []) {
  const selected = new Set(sections.map((section) => trimSlashes(section)))
  if (selected.size === 0) return new Map<string, OrderedPage[]>()
  const groups = new Map<string, OrderedPage[]>()
  for (const page of pages) {
    const section = page.entry.routePath.split("/")[1]
    if (!selected.has(section) || section === "") continue
    const group = groups.get(section) ?? []
    group.push(page)
    groups.set(section, group)
  }
  return groups
}

function resolveLlmsConfig(config: ResolvedConfig): ResolvedLlmsConfig {
  const input = typeof config.seo.llms === "object" ? config.seo.llms : {}
  return {
    ...input,
    fullFileName: input.fullFileName ?? "llms-full.txt",
    includeFull: input.includeFull ?? true,
    indexFileName: input.indexFileName ?? "llms.txt",
    pages: input.pages ?? true,
  }
}

/** Exported pages in sidebar order, so a reader meets the guide before the reference. */
function getLlmsEntries(entries: RouteManifestEntry[], config: ResolvedConfig): OrderedPage[] {
  return sortByReadingOrder(
    entries.filter((entry) => isLlmsPage(entry)),
    {
      defaultLocaleId: getDefaultLocaleId(config.i18n),
      localeIds: config.i18n === false ? undefined : config.i18n.locales.map((locale) => locale.id),
      sectionOrder: config.sidebar.sectionOrder,
    }
  )
}
