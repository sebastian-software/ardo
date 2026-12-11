import type { Plugin } from "vite"

import type { ResolvedConfig, SerializedClientConfig } from "../config/types"
import type { CollectionsConfig } from "./collections"

import { readCollections } from "./collections"
import { detectGitHash } from "./git-utils"
import {
  createRouteManifestOptions,
  type RouteManifestEntry,
  scanRouteManifest,
} from "./route-manifest"
import { createSearchRecords, type SearchDoc } from "./search-index"
import { generateContextSidebars } from "./sidebar-index"
import { generateContextSectionIndexes } from "./sidebar-section-indexes"

export const VIRTUAL_MODULE_ID = "virtual:ardo/config"
export const VIRTUAL_GENERATED_SIDEBARS_ID = "virtual:ardo/generated-sidebars"
export const VIRTUAL_SEARCH_LOADERS_ID = "virtual:ardo/search-loaders"
export const VIRTUAL_SEARCH_ID = "virtual:ardo/search-index"
export const VIRTUAL_COLLECTIONS_ID = "virtual:ardo/collections"

export const RESOLVED_IDS: Record<string, string> = {
  [VIRTUAL_MODULE_ID]: `\0${VIRTUAL_MODULE_ID}`,
  [VIRTUAL_GENERATED_SIDEBARS_ID]: `\0${VIRTUAL_GENERATED_SIDEBARS_ID}`,
  [VIRTUAL_SEARCH_LOADERS_ID]: `\0${VIRTUAL_SEARCH_LOADERS_ID}`,
  [VIRTUAL_SEARCH_ID]: `\0${VIRTUAL_SEARCH_ID}`,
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
}

/** The main plugin's hooks that serve Ardo's virtual modules. */
export function createVirtualModuleHooks(
  state: ArdoVirtualModuleState
): Pick<Plugin, "buildStart" | "load" | "resolveId"> {
  return {
    buildStart() {
      // Each environment build reads the routes as they are when it starts.
      state.routeScan = undefined
    },
    resolveId(id) {
      return resolveVirtualModuleId(id)
    },
    async load(id) {
      const loaders = id === RESOLVED_IDS[VIRTUAL_SEARCH_LOADERS_ID]
      return loadVirtualModule(id, state, loaders ? this.environment.config.consumer : undefined)
    },
  }
}

export function resolveVirtualModuleId(id: string): string | undefined {
  if (id.startsWith(`${VIRTUAL_SEARCH_ID}?locale=`)) return `\0${id}`
  return RESOLVED_IDS[id]
}

/**
 * The routes of the current build, scanned once per build. The dev server scans on every call,
 * since route files change while it runs.
 */
export function readRouteManifest(
  state: ArdoVirtualModuleState,
  config: ResolvedConfig
): Promise<RouteManifestEntry[]> {
  const scan = () => scanRouteManifest(state.routesDir, createRouteManifestOptions(config))
  if (state.command !== "build") return scan()
  state.routeScan ??= { manifest: scan() }
  return state.routeScan.manifest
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
  /** The environment's consumer; the server render never loads search indexes. */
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

  if (id === RESOLVED_IDS[VIRTUAL_GENERATED_SIDEBARS_ID]) {
    return generatedSidebarsModule(
      state.routesDir,
      createRouteManifestOptions(state.resolvedConfig)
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

async function generatedSidebarsModule(
  routesDir: string,
  options: ReturnType<typeof createRouteManifestOptions>
): Promise<string> {
  const sidebars = await generateContextSidebars(routesDir, options)
  const sectionIndexes = await generateContextSectionIndexes(routesDir, options)
  return `export default ${JSON.stringify(sidebars)}; export const sectionIndexes = ${JSON.stringify(sectionIndexes)}`
}

function searchIndexModule(id: string, searchIndex: SearchDoc[]): string {
  const locale = id.includes("?locale=")
    ? decodeURIComponent(id.slice(id.indexOf("?locale=") + "?locale=".length))
    : undefined
  const docs = locale == null ? searchIndex : searchIndex.filter((doc) => doc.localeId === locale)
  return `export default ${JSON.stringify(docs.map(({ id: documentId, title, pageTitle, content, excerpt, path, section }) => ({ id: documentId, title, pageTitle, content, excerpt, path, section })))}`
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
