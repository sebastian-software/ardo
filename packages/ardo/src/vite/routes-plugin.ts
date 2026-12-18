import type { Plugin, ViteDevServer } from "vite"

import { existsSync } from "node:fs"
import path from "node:path"
import type { ResolvedConfig } from "../config/types"
import type { ContentRouteLookup } from "./content-sources"
import { resolveRoutePublicPath } from "../shared/route-links"
import { isMarkdownFile } from "../shared/url"

import { findArdoPackageRoot } from "./managed-runtime"
import {
  createRouteSourceCache,
  forgetRouteSourceFile,
  forgetRouteSourceFiles,
  getRouteSources,
  readRouteSources,
  type RouteSourceCache,
} from "./route-sources"
import { isPathInsideDirectory, normalizePath, resolveRoutesDir } from "./path-utils"
import { serializeClientPaths } from "./client-paths"
import { withRouteFallbacks } from "./i18n-routes"
import { isDynamicRoutePath, DYNAMIC_ROUTE_WARNING } from "./route-manifest"
import { type RouteInfo, scanRoutesSync } from "./routes-core"

/** What the routes plugin shares with the other Ardo plugins. */
export type RoutesPluginState = {
  resolvedConfig?: ResolvedConfig
  contentRoutes?: ContentRouteLookup
  /**
   * Set by a dev server: forget the route files a generator rewrote without the watcher
   * reporting them, before it invalidates the route modules.
   */
  forgetRouteSources?: (isAffected: (file: string) => boolean) => void
}

export type ArdoRoutesPluginOptions = {
  /** Directory where routes are located (default: "./app/routes") */
  routesDir?: string
}

/**
 * The deprecated `routes` option never turned routing off, and its `routesDir` changed only the
 * route table while sidebars, search, and the sitemap read the top-level `routesDir`. Reject that
 * split and warn that anything else has no effect.
 */
export function checkRoutesOption(routes: unknown): void {
  if (routes === undefined) return
  if (typeof routes === "object" && routes !== null && "routesDir" in routes) {
    throw new Error(
      "[ardo] routes.routesDir is not supported: it moved only the route table, while sidebars, search, and the sitemap kept reading app/routes. Set the top-level routesDir option instead."
    )
  }
  console.warn(
    "[ardo] The routes option is deprecated and has no effect; routes: false does not disable routing. Remove it, and set the top-level routesDir to change where routes live."
  )
}

export const VIRTUAL_ROUTES_ID = "virtual:ardo/routes"
/** The root module and every logical route path: what the client entry needs for links. */
export const VIRTUAL_CLIENT_ROUTES_ID = "virtual:ardo/client-routes"
/** Route id to page module loader, imported lazily when a page names no module URL. */
export const VIRTUAL_PAGE_LOADERS_ID = "virtual:ardo/page-loaders"
export const VIRTUAL_ENTRY_CLIENT_ID = "virtual:ardo/entry-client"
export const VIRTUAL_ENTRY_SERVER_ID = "virtual:ardo/entry-server"

const RESOLVED = {
  [VIRTUAL_ROUTES_ID]: `\0${VIRTUAL_ROUTES_ID}`,
  [VIRTUAL_CLIENT_ROUTES_ID]: `\0${VIRTUAL_CLIENT_ROUTES_ID}`,
  [VIRTUAL_PAGE_LOADERS_ID]: `\0${VIRTUAL_PAGE_LOADERS_ID}`,
  [VIRTUAL_ENTRY_CLIENT_ID]: `\0${VIRTUAL_ENTRY_CLIENT_ID}`,
  [VIRTUAL_ENTRY_SERVER_ID]: `\0${VIRTUAL_ENTRY_SERVER_ID}`,
} as const

type VirtualId = keyof typeof RESOLVED

/**
 * Provide the route table and Ardo's client and server entries as virtual
 * modules. Every file in the routes directory becomes a lazily loaded page.
 * The server renders from the full route table. The client entry carries only
 * the logical paths and loads the page module the server names; the loader
 * table is a separate, lazily imported chunk for pages without that URL.
 */
export function ardoRoutesPlugin(
  options: ArdoRoutesPluginOptions = {},
  state?: RoutesPluginState
): Plugin {
  let root = process.cwd()
  let routesDir = resolveRoutesDir(root, options.routesDir)
  let warn: (message: string) => void
  const scan = createRouteScan(
    () => routesDir,
    (file) => warn(`[ardo] ${file}: ${DYNAMIC_ROUTE_WARNING}`)
  )
  // Only a dev server keeps route sources between rebuilds: its watcher says what changed. One
  // plugin instance serves one dev server at a time.
  let cache: RouteSourceCache | undefined

  return {
    name: "ardo:routes",
    enforce: "pre",

    configResolved(config) {
      warn = (message) => config.logger.warnOnce(message)
      root = config.root
      routesDir = resolveRoutesDir(root, options.routesDir)
      scan.reset()
      if (cache != null) Object.assign(cache, createRouteSourceCache())
    },

    resolveId(id) {
      return isVirtualId(id) ? RESOLVED[id] : undefined
    },

    async load(id) {
      if (id === RESOLVED[VIRTUAL_ROUTES_ID]) {
        const input = {
          root,
          routesDir,
          config: state?.resolvedConfig,
          routes: scan.read(this.environment?.name, id),
          contentRoutes: state?.contentRoutes,
          cache,
        }
        return createRoutesModule({ ...input, sources: await readRouteSources(input) })
      }
      if (id === RESOLVED[VIRTUAL_CLIENT_ROUTES_ID]) {
        return createClientRoutesModule({
          routesDir,
          routes: withRouteFallbacks(
            scan.read(this.environment?.name, id),
            state?.resolvedConfig?.i18n
          ),
        })
      }
      if (id === RESOLVED[VIRTUAL_PAGE_LOADERS_ID]) {
        return createPageLoadersModule({
          root,
          routesDir,
          routes: scan.read(this.environment?.name, id),
        })
      }
      if (id === RESOLVED[VIRTUAL_ENTRY_CLIENT_ID]) {
        return `import ${JSON.stringify(resolveArdoEntry("client"))}\n`
      }
      if (id === RESOLVED[VIRTUAL_ENTRY_SERVER_ID]) {
        const serverContext = path.join(path.dirname(routesDir), "server.ts")
        const entry = JSON.stringify(resolveArdoEntry("server"))
        if (!existsSync(serverContext)) return `export * from ${entry}\n`
        return `import { renderPage as render } from ${entry};
import { withRenderContext } from ${JSON.stringify(normalizePath(serverContext))};
export { getStaticPaths, routes } from ${entry};
export const renderPage = (path, options) => withRenderContext({ path, staticNotFound: options.notFound, render: () => render(path, options) });\n`
      }
      return null
    },

    configureServer(server) {
      const known = createRouteSourceCache()
      cache = known
      if (state != null)
        state.forgetRouteSources = (isAffected) => forgetRouteSourceFiles(known, isAffected)
      server.watcher.add(routesDir)
      forgetChangedSources(server, routesDir, known)
      const handleChange = (changedPath: string) => {
        if (isRouteFile(changedPath, routesDir) || isRootFile(changedPath, routesDir))
          invalidateRoutes(server, scan)
      }
      server.watcher.on("add", handleChange)
      server.watcher.on("unlink", handleChange)
      server.watcher.on("change", (changedPath: string) => {
        if (!isRouteFile(changedPath, routesDir)) return
        // Changing a Markdown file can change its source declaration. Discard its stale
        // route metadata even when the browser can refresh the page in place.
        const environment = server.environments.ssr
        const module = environment?.moduleGraph.getModuleById(RESOLVED[VIRTUAL_ROUTES_ID])
        if (module != null) environment.moduleGraph.invalidateModule(module)
      })
    },
  }
}

/**
 * Forget what the dev server's route source cache knows about each file the watcher reports, so
 * the next route table rebuild reads it again and keeps everything else. A `.gitignore` change
 * forgets every ignore status; ignore files outside the watched project, such as a parent
 * folder's `.gitignore` or `.git/info/exclude`, apply from the next server start.
 */
function forgetChangedSources(server: ViteDevServer, routesDir: string, cache: RouteSourceCache) {
  server.watcher.on("all", (event: string, changedPath: string) => {
    forgetRouteSourceFile(cache, changedPath)
    // A change to a Markdown route under a path in another form than the route scan's would
    // leave its entry stale, so read every route again instead. A route of the latest rebuild
    // stays known, so a second save before the next rebuild forgets only that file again.
    if (
      event === "change" &&
      isRouteFile(changedPath, routesDir) &&
      isMarkdownFile(changedPath) &&
      !cache.routes.has(normalizePath(changedPath))
    )
      cache.files.clear()
  })
}

/**
 * Generate the full route table module for the routes in `routesDir`, which only the server
 * entry imports. `routes` is a scan of that directory; without it the directory is scanned.
 */
export function createRoutesModule({
  root,
  routesDir,
  config,
  routes = scanRoutesSync({ dir: routesDir, rootDir: routesDir }),
  contentRoutes,
  sources = getRouteSources({ root, routesDir, config, routes, contentRoutes }),
}: {
  root: string
  routesDir: string
  config?: ResolvedConfig
  routes?: readonly RouteInfo[]
  contentRoutes?: ContentRouteLookup
  sources?: ReturnType<typeof getRouteSources>
}) {
  const publicPaths = new Map<string, string>()
  const entries = sortRoutes(withRouteFallbacks(routes, config?.i18n)).map((route) => {
    const source = sources.get(route.filePath)
    let mountedPath = route.path
    const fields: Record<string, string> = {}
    if (route.fallbackLocale != null) fields.fallbackLocale = route.fallbackLocale
    // The browser derives the same public path from the logical path for links.
    const publicPath = resolveRoutePublicPath(route.path, config)
    if (config != null && publicPath != null) {
      mountedPath = `/${publicPath.slice(config.base.length)}`.replace(/\/$/u, "") || "/"
      fields.logicalPath = route.path
      fields.publicPath = publicPath
    }
    const key = mountedPath.replace(/\/$/u, "") || "/"
    const collision = publicPaths.get(key)
    if (collision != null)
      throw new Error(
        `[ardo] Multiple routes resolve to the same public URL ${mountedPath}: ${collision} and ${route.filePath}.`
      )
    publicPaths.set(key, route.filePath)
    const identityFields = Object.entries(fields)
      .map(([field, value]) => `${field}: ${JSON.stringify(value)}, `)
      .join("")
    return `  { id: ${JSON.stringify(toRouteId(root, route))}, path: ${JSON.stringify(mountedPath)}, ${identityFields}load: () => import(${JSON.stringify(normalizePath(route.filePath))}), source: ${JSON.stringify(source)} },`
  })
  return `${createRootPrelude(routesDir)}export { rootModule }\nexport const routes = [\n${entries.join("\n")}\n]\n`
}

/**
 * Generate the client's route module: the root module and the logical path of
 * every route, in route table order. Links derive their public addresses from
 * these paths on both render sides, so the server imports them from here too.
 */
export function createClientRoutesModule({
  routesDir,
  routes = scanRoutesSync({ dir: routesDir, rootDir: routesDir }),
}: {
  routesDir: string
  routes?: readonly RouteInfo[]
}): string {
  const paths = sortRoutes(routes).map((route) => route.path)
  return `${createRootPrelude(routesDir)}export { rootModule }\nexport const paths = ${serializeClientPaths(paths)}\n`
}

/**
 * Generate the map from route id to a lazy import of its page. Each import
 * keeps the page a dynamic entry of the client build, with its own chunk.
 */
export function createPageLoadersModule({
  root,
  routesDir,
  routes = scanRoutesSync({ dir: routesDir, rootDir: routesDir }),
}: {
  root: string
  routesDir: string
  routes?: readonly RouteInfo[]
}): string {
  const loaders = sortRoutes(routes).map(
    (route) =>
      `  ${JSON.stringify(toRouteId(root, route))}: () => import(${JSON.stringify(normalizePath(route.filePath))}),`
  )
  return `export default {\n${loaders.join("\n")}\n}\n`
}

/**
 * Import the root module and Ardo's stylesheet, in that order. The root
 * module's CSS comes first, so a cascade-layer order it declares, such as
 * Tailwind's, also places Ardo's `ardo` layer. Unlayered site CSS beats that
 * layer whatever the order.
 */
function createRootPrelude(routesDir: string): string {
  const rootFile = rootFilePath(routesDir)
  // Without app/root.tsx the site is `<ArdoRoot />`, which is a complete site.
  // Only such sites import it here, so a custom root never bundles it.
  const rootImport = existsSync(rootFile)
    ? `import * as rootModule from ${JSON.stringify(normalizePath(rootFile))}`
    : 'import { ArdoRoot } from "ardo/ui"\nconst rootModule = { default: ArdoRoot }'
  return `${rootImport}\nimport "ardo/ui/styles.css"\n`
}

/** Route id: the route file relative to the project root, as Vite's manifest keys it. */
export function toRouteId(root: string, route: Pick<RouteInfo, "filePath">): string {
  return normalizePath(path.relative(root, route.filePath))
}

/**
 * Path of one of Ardo's entries. Published builds use `dist`; Ardo's own tests
 * run from source.
 */
export function resolveArdoEntry(name: "client" | "server"): string {
  if (/\.tsx?$/u.test(import.meta.filename)) {
    return path.join(import.meta.dirname, "../entries", `${name}.tsx`)
  }
  return path.join(findArdoPackageRoot(), "dist/entries", `${name}.js`)
}

function sortRoutes(routes: readonly RouteInfo[]): RouteInfo[] {
  // A fixed locale keeps the route table, and so the built chunks, the same on every machine.
  return [...routes].sort((left, right) => left.path.localeCompare(right.path, "en"))
}

function isVirtualId(id: string): id is VirtualId {
  return Object.hasOwn(RESOLVED, id)
}

function isRouteFile(changedPath: string, routesDir: string): boolean {
  const normalizedPath = normalizePath(changedPath)
  return (
    isPathInsideDirectory(normalizedPath, routesDir) &&
    (normalizedPath.endsWith(".md") ||
      normalizedPath.endsWith(".mdx") ||
      normalizedPath.endsWith(".tsx"))
  )
}

function rootFilePath(routesDir: string): string {
  return path.join(path.dirname(routesDir), "root.tsx")
}

/** Adding or deleting app/root.tsx switches between it and the `<ArdoRoot />` fallback. */
function isRootFile(changedPath: string, routesDir: string): boolean {
  return normalizePath(changedPath) === normalizePath(rootFilePath(routesDir))
}

/** The modules generated from the routes directory, in every environment. */
const ROUTE_MODULE_IDS = [
  RESOLVED[VIRTUAL_ROUTES_ID],
  RESOLVED[VIRTUAL_CLIENT_ROUTES_ID],
  RESOLVED[VIRTUAL_PAGE_LOADERS_ID],
]

/**
 * One scan of the routes directory, shared by the three route modules, so a server route
 * table, client paths and page loaders built from one scan always list the same routes. A new
 * scan starts when the routes are invalidated, or when an environment loads a route module it
 * already loaded from the current scan: the module graph invalidated it, as other Ardo plugins
 * do after regenerating route files.
 */
function createRouteScan(
  routesDir: () => string,
  reportSkipped: (file: string) => void
): {
  read: (environment: string | undefined, id: string) => readonly RouteInfo[]
  reset: () => void
} {
  let routes: readonly RouteInfo[] | undefined
  const served = new Set<string>()
  const reset = () => {
    routes = undefined
    served.clear()
  }
  return {
    read(environment, id) {
      const key = `${environment ?? ""} ${id}`
      if (served.has(key)) reset()
      served.add(key)
      routes ??= scanRoutesSync({ dir: routesDir(), rootDir: routesDir() }).filter((route) => {
        if (!isDynamicRoutePath(route.path)) return true
        reportSkipped(route.filePath)
        return false
      })
      return routes
    },
    reset,
  }
}

function invalidateRoutes(server: ViteDevServer, scan: { reset: () => void }): void {
  scan.reset()
  for (const environment of Object.values(server.environments)) {
    for (const id of ROUTE_MODULE_IDS) {
      const module = environment.moduleGraph.getModuleById(id)
      if (module != null) environment.moduleGraph.invalidateModule(module)
    }
  }
  server.ws.send({ type: "full-reload" })
}
