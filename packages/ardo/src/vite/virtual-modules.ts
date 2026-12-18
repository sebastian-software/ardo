import type { Plugin } from "vite"

import type { ResolvedConfig, SerializedClientConfig } from "../config/types"
import type { CollectionsConfig } from "../config/collections"

import { readCollections } from "./collections"
import { detectGitHash } from "./git-utils"
import { hasPageMarkdownFiles, isLlmsPage, toPageMarkdownPath } from "./llms-pages"
import {
  createRouteManifestOptions,
  type RouteManifestEntry,
  scanRouteManifest,
} from "./route-manifest"
import {
  type GeneratedSidebarData,
  generatedSidebarSectionModule,
  generatedSidebarsModule,
  generateSidebarData,
  readGeneratedSidebarSectionKey,
  VIRTUAL_GENERATED_SIDEBARS_ID,
} from "./generated-sidebar-modules"
import { createSearchRecords, type SearchDoc } from "./search-index"
import {
  filterSearchLocale,
  packExcerpt,
  readSearchModuleQuery,
  searchHeadingsModule,
  searchModuleId,
  searchTextModule,
  VIRTUAL_SEARCH_HEADINGS_ID,
  VIRTUAL_SEARCH_TEXT_ID,
} from "./search-modules"

export { VIRTUAL_GENERATED_SIDEBARS_ID, VIRTUAL_SEARCH_HEADINGS_ID, VIRTUAL_SEARCH_TEXT_ID }
export const VIRTUAL_MODULE_ID = "virtual:ardo/config"
export const VIRTUAL_SEARCH_LOADERS_ID = "virtual:ardo/search-loaders"
export const VIRTUAL_SEARCH_ID = "virtual:ardo/search-index"
export const VIRTUAL_MARKDOWN_PAGES_ID = "virtual:ardo/markdown-pages"
export const VIRTUAL_COLLECTIONS_ID = "virtual:ardo/collections"

export const RESOLVED_IDS: Record<string, string> = {
  [VIRTUAL_MODULE_ID]: `\0${VIRTUAL_MODULE_ID}`,
  [VIRTUAL_GENERATED_SIDEBARS_ID]: `\0${VIRTUAL_GENERATED_SIDEBARS_ID}`,
  [VIRTUAL_SEARCH_LOADERS_ID]: `\0${VIRTUAL_SEARCH_LOADERS_ID}`,
  [VIRTUAL_SEARCH_ID]: `\0${VIRTUAL_SEARCH_ID}`,
  [VIRTUAL_SEARCH_HEADINGS_ID]: `\0${VIRTUAL_SEARCH_HEADINGS_ID}`,
  [VIRTUAL_MARKDOWN_PAGES_ID]: `\0${VIRTUAL_MARKDOWN_PAGES_ID}`,
  [VIRTUAL_COLLECTIONS_ID]: `\0${VIRTUAL_COLLECTIONS_ID}`,
}

/** A build's one scan of the routes, shared by its search modules and build outputs. */
export type RouteScan = {
  manifest: Promise<RouteManifestEntry[]>
  search?: Promise<SearchDoc[]>
}

export type ArdoVirtualModuleState = {
  collections?: CollectionsConfig
  /** Vite's command; a build scans its routes once, the dev server on every load. */
  command?: "build" | "serve"
  resolvedConfig?: ResolvedConfig
  routesDir: string
  /** The current build's route scan; the plugin clears it when an environment starts building. */
  routeScan?: RouteScan
  /** The current build's generated sidebars, shared by the eager module and the section modules. */
  sidebarScan?: Promise<GeneratedSidebarData>
  /** The development server's latest search records, shared by modules that load together. */
  devSearchScan?: { at: number; records: Promise<SearchDoc[]> }
}

/**
 * How long the development server reuses its latest search records. The headings and their
 * text shards load within moments of each other and must describe the same records. An edit
 * clears them at once.
 */
const DEV_SEARCH_SCAN_MS = 2000

/** The main plugin's hooks that serve Ardo's virtual modules. */
export function createVirtualModuleHooks(
  state: ArdoVirtualModuleState
): Pick<Plugin, "buildStart" | "load" | "resolveId"> {
  return {
    buildStart() {
      // Each environment build reads the routes as they are when it starts.
      state.routeScan = undefined
      state.sidebarScan = undefined
    },
    resolveId(id) {
      return resolveVirtualModuleId(id)
    },
    async load(id) {
      if (id === RESOLVED_IDS[VIRTUAL_MARKDOWN_PAGES_ID]) {
        return markdownPagesModule(state, this.environment.config.consumer)
      }
      const byConsumer =
        id === RESOLVED_IDS[VIRTUAL_SEARCH_LOADERS_ID] ||
        id === RESOLVED_IDS[VIRTUAL_GENERATED_SIDEBARS_ID]
      return loadVirtualModule(id, state, byConsumer ? this.environment.config.consumer : undefined)
    },
  }
}

export function resolveVirtualModuleId(id: string): string | undefined {
  if (id.startsWith(`${VIRTUAL_SEARCH_ID}?locale=`)) return `\0${id}`
  if (id.startsWith(`${VIRTUAL_SEARCH_HEADINGS_ID}?locale=`)) return `\0${id}`
  if (id.startsWith(`${VIRTUAL_SEARCH_TEXT_ID}?`) && readSearchModuleQuery(id).shard != null)
    return `\0${id}`
  if (
    id.startsWith(`${VIRTUAL_GENERATED_SIDEBARS_ID}?`) &&
    readGeneratedSidebarSectionKey(id) != null
  )
    return `\0${id}`
  return RESOLVED_IDS[id]
}

/** Only pages with concrete output paths participate in navigation and deployment. */
export function scanStaticRouteManifest(routesDir: string, config: ResolvedConfig) {
  return scanRouteManifest(routesDir, { ...createRouteManifestOptions(config), staticOnly: true })
}

/**
 * The routes of the current build, scanned once per build. The dev server scans on every call,
 * since route files change while it runs.
 */
export function readRouteManifest(
  state: ArdoVirtualModuleState,
  config: ResolvedConfig
): Promise<RouteManifestEntry[]> {
  const scan = () => scanStaticRouteManifest(state.routesDir, config)
  if (state.command !== "build") return scan()
  state.routeScan ??= { manifest: scan() }
  return state.routeScan.manifest
}

/** The generated sidebars of the current build, read once per build like its route scan. */
async function readSidebarData(
  state: ArdoVirtualModuleState,
  config: ResolvedConfig
): Promise<GeneratedSidebarData> {
  const generate = () => generateSidebarData(state.routesDir, createRouteManifestOptions(config))
  if (state.command !== "build") return generate()
  state.sidebarScan ??= generate()
  return state.sidebarScan
}

/** The eager sidebar module, or the module of one section's tree. */
async function loadGeneratedSidebarModule(
  id: string,
  consumer: "client" | "server" | undefined,
  read: () => Promise<GeneratedSidebarData>
): Promise<string | undefined> {
  if (id === RESOLVED_IDS[VIRTUAL_GENERATED_SIDEBARS_ID]) {
    return generatedSidebarsModule(await read(), consumer)
  }
  const key = id.startsWith(`${RESOLVED_IDS[VIRTUAL_GENERATED_SIDEBARS_ID]}?`)
    ? readGeneratedSidebarSectionKey(id)
    : undefined
  return key == null ? undefined : generatedSidebarSectionModule(await read(), key)
}

/** Search records for every locale, built once per build from its route scan. */
async function readSearchRecords(
  state: ArdoVirtualModuleState,
  config: ResolvedConfig
): Promise<SearchDoc[]> {
  if (state.command !== "build") {
    const recent = state.devSearchScan
    if (recent != null && performance.now() - recent.at < DEV_SEARCH_SCAN_MS) return recent.records
    const records = readRouteManifest(state, config).then((entries) => createSearchRecords(entries))
    state.devSearchScan = { at: performance.now(), records }
    return records
  }
  const manifest = readRouteManifest(state, config)
  if (state.routeScan == null) return createSearchRecords(await manifest)
  state.routeScan.search ??= manifest.then((entries) => createSearchRecords(entries))
  return state.routeScan.search
}

export async function loadVirtualModule(
  id: string,
  state: ArdoVirtualModuleState,
  /**
   * The environment's consumer. The server render needs no search or Markdown index, and reads every
   * generated sidebar synchronously, while the browser loads them per section.
   */
  consumer?: "client" | "server"
): Promise<string | undefined> {
  if (state.resolvedConfig == null) {
    return undefined
  }

  if (id === RESOLVED_IDS[VIRTUAL_MODULE_ID]) {
    const clientConfig: SerializedClientConfig = {
      title: state.resolvedConfig.title,
      description: state.resolvedConfig.description,
      siteUrl: state.resolvedConfig.siteUrl,
      base: state.resolvedConfig.base,
      deploymentBase: state.resolvedConfig.deploymentBase,
      lang: state.resolvedConfig.lang,
      versioning: state.resolvedConfig.versioning,
      sidebar: state.resolvedConfig.sidebar,
      // A DOM outline reads its heading levels here, like the build-time outline does.
      markdown: { toc: state.resolvedConfig.markdown.toc },
      i18n: state.resolvedConfig.i18n,
      project: state.resolvedConfig.project,
      // Pages link ard.json from the server render; JSON drops the key when it is absent.
      agentDiscoveryUrl: state.resolvedConfig.agentDiscoveryUrl,
      // The server render turns this into view transition styles and speculation rules.
      navigation: state.resolvedConfig.navigation,
      // Page links, canonical, and alternate links follow it; absent keeps the earlier spelling.
      trailingSlash: state.resolvedConfig.trailingSlash,
      // A pinned buildTime keeps the footer on the moment the publication used.
      buildTime: state.resolvedConfig.buildTime ?? new Date().toISOString(),
      // A configured hash, "" included, wins and skips the Git command.
      buildHash:
        state.resolvedConfig.buildHash ??
        detectGitHash(state.resolvedConfig.sourceRoot ?? state.resolvedConfig.root),
    }
    return `export default ${JSON.stringify(clientConfig)}`
  }

  if (id.startsWith(RESOLVED_IDS[VIRTUAL_GENERATED_SIDEBARS_ID])) {
    return loadGeneratedSidebarModule(
      id,
      consumer,
      readSidebarData.bind(undefined, state, state.resolvedConfig)
    )
  }

  const searchModule = loadSearchModule(id, { config: state.resolvedConfig, consumer, state })
  if (searchModule != null) return searchModule

  if (id === RESOLVED_IDS[VIRTUAL_COLLECTIONS_ID]) {
    const collections = await readCollections({
      collections: state.collections,
      root: state.resolvedConfig.root,
    })
    return `export const collections = ${JSON.stringify(collections)}; export function getCollection(name) { return collections[name] ?? []; } export default collections;`
  }

  return undefined
}

async function markdownPagesModule(
  state: ArdoVirtualModuleState,
  consumer: "client" | "server"
): Promise<string> {
  const config = state.resolvedConfig
  if (consumer === "server" || config == null || !hasPageMarkdownFiles(config)) {
    return "export default []"
  }
  const entries = await readRouteManifest(state, config)
  const paths = entries
    .filter((entry) => isLlmsPage(entry))
    .map(({ publicPath }) => [publicPath, toPageMarkdownPath(publicPath)])
  return `export default ${JSON.stringify(paths)}`
}

/** The code of the search module `id` names, if it names one. */
function loadSearchModule(
  id: string,
  {
    config,
    consumer,
    state,
  }: {
    config: ResolvedConfig
    consumer: "client" | "server" | undefined
    state: ArdoVirtualModuleState
  }
): string | Promise<string> | undefined {
  if (id === RESOLVED_IDS[VIRTUAL_SEARCH_LOADERS_ID]) {
    return consumer === "server" ? serverSearchLoadersModule(config) : searchLoadersModule(config)
  }
  const searchModule = readSearchModule(id)
  return searchModule == null ? undefined : readSearchRecords(state, config).then(searchModule)
}

/** The search module `id` names, as a function of every locale's records. */
function readSearchModule(id: string): ((docs: SearchDoc[]) => string) | undefined {
  const { locale, shard } = readSearchModuleQuery(id)
  const isModule = (virtualId: string) =>
    id === RESOLVED_IDS[virtualId] || id.startsWith(`${RESOLVED_IDS[virtualId]}?`)
  if (isModule(VIRTUAL_SEARCH_ID)) return (docs) => searchIndexModule(id, docs)
  if (isModule(VIRTUAL_SEARCH_HEADINGS_ID)) {
    return (docs) => searchHeadingsModule(filterSearchLocale(docs, locale), locale ?? "")
  }
  if (!id.startsWith(`\0${VIRTUAL_SEARCH_TEXT_ID}?`) || shard == null) return undefined
  // A shard past the end, after an edit removed text, completes no record.
  return (docs) =>
    searchTextModule(filterSearchLocale(docs, locale), shard) ?? "export default [0, []];"
}

/** Every record with its full text, for code that imports `virtual:ardo/search-index`. */
function searchIndexModule(moduleId: string, searchIndex: SearchDoc[]): string {
  const docs = filterSearchLocale(searchIndex, readSearchModuleQuery(moduleId).locale)
  // Group page-level fields before section text so repeated prefixes compress together.
  const records = docs.map(({ path, section, pageTitle, id, title, content, excerpt, table }) => ({
    path,
    section,
    pageTitle,
    id,
    title,
    content,
    excerpt: packExcerpt(content, excerpt),
    table,
  }))
  // Restore the public shape once, when this locale's lazy module loads.
  return `const docs = ${JSON.stringify(records)};
for (const doc of docs) {
  if (Array.isArray(doc.excerpt)) doc.excerpt = doc.content.slice(...doc.excerpt);
}
export default docs;`
}

/** Site search loads a locale's headings first; they load its text shards. */
function searchLoadersModule(config: ResolvedConfig): string {
  const locales = searchLocales(config)
  return `export default {${locales.map((locale) => `${JSON.stringify(locale)}: () => import(${JSON.stringify(searchModuleId(VIRTUAL_SEARCH_HEADINGS_ID, locale))})`).join(",")}}`
}

/**
 * The server bundle imports the UI, and so these loaders, but only the browser loads search.
 * Its loaders reject instead of bundling and generating every index once more.
 */
function serverSearchLoadersModule(config: ResolvedConfig): string {
  const loader = `() => Promise.reject(new Error("[ardo] Search indexes load in the browser."))`
  return `export default {${searchLocales(config)
    .map((locale) => `${JSON.stringify(locale)}: ${loader}`)
    .join(",")}}`
}

function searchLocales(config: ResolvedConfig): string[] {
  return config.i18n === false ? [""] : config.i18n.locales.map((locale) => locale.id)
}
