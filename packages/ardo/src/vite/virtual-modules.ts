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

export { VIRTUAL_GENERATED_SIDEBARS_ID }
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
}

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

  if (id === RESOLVED_IDS[VIRTUAL_SEARCH_LOADERS_ID]) {
    return consumer === "server"
      ? serverSearchLoadersModule(state.resolvedConfig)
      : searchLoadersModule(state.resolvedConfig)
  }

  if (
    id === RESOLVED_IDS[VIRTUAL_SEARCH_ID] ||
    id.startsWith(`${RESOLVED_IDS[VIRTUAL_SEARCH_ID]}?locale=`)
  ) {
    return searchIndexModule(id, await readSearchRecords(state, state.resolvedConfig))
  }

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

function searchIndexModule(moduleId: string, searchIndex: SearchDoc[]): string {
  const locale = moduleId.includes("?locale=")
    ? decodeURIComponent(moduleId.slice(moduleId.indexOf("?locale=") + "?locale=".length))
    : undefined
  const docs = locale == null ? searchIndex : searchIndex.filter((doc) => doc.localeId === locale)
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

/** The excerpt usually occurs verbatim in the indexed text. Use UTF-16 offsets for slice. */
function packExcerpt(content: string, excerpt: string): string | [number, number] {
  if (excerpt.length < 12) return excerpt
  const start = content.indexOf(excerpt)
  return start === -1 ? excerpt : [start, start + excerpt.length]
}

function searchLoadersModule(config: ResolvedConfig): string {
  const locales = searchLocales(config)
  return `export default {${locales.map((locale) => `${JSON.stringify(locale)}: () => import(${JSON.stringify(locale === "" ? VIRTUAL_SEARCH_ID : `${VIRTUAL_SEARCH_ID}?locale=${encodeURIComponent(locale)}`)})`).join(",")}}`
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
