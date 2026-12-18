import type { Connect, Plugin } from "vite"

import { transformWithOxc } from "vite"

import type { ArdoConfig } from "../config/types"
import type { NativeMarkdownFormat } from "../markdown/native-metadata"

import { countFallbacks } from "../markdown/ferriki"
import { buildCacheKey, getBuildCache } from "./build-cache"
import {
  type MdxRouteInput,
  type PrepareRouteImages,
  type PreparedMdxRoute,
  compileMdxRouteModuleWithCode,
  prepareMdxRouteWithImages,
} from "./mdx-compile"
import type { PublicationPostBinding } from "./publication-routes"
import { frameRouteError, ROUTE_SOURCE_MAPS_PLUGIN, type RouteSourceMaps } from "./route-diagnostic"
import { readSidebarPageFrontmatter } from "./sidebar-frontmatter"

type CompileInput = {
  prepareImages?: PrepareRouteImages
  format: NativeMarkdownFormat
  markdownConfig: ArdoConfig["markdown"]
  /** The page's Markdown file URL, when the build writes one for this route. */
  pageMarkdownPath: string | undefined
  /** The modules a generated publication post mounts, for exactly those routes. */
  publicationPost: PublicationPostBinding | undefined
  source: string
  sourceName: string
  refresh: boolean
}

/** What the plugin knows about one route file. */
export type RouteContext = {
  frontmatterConfig?: ArdoConfig["markdown"]
  pageMarkdownPath?: string
  publicationPost?: PublicationPostBinding
  prepareImages?: PrepareRouteImages
  /** The image files this route reads, filled while it compiles. */
  imageDependencies?: Set<string>
}

type CompiledRouteModule = Awaited<ReturnType<typeof compileRouteModule>>

type CompiledRouteEntry = { result: Promise<CompiledRouteModule>; source: string }

/**
 * The client and server builds compile every route, and each config evaluation
 * creates new plugin instances, so the cache is shared by module and keyed by
 * the Markdown options, the file, and its exact source.
 */
const compiledRoutes = new Map<string, CompiledRouteEntry>()

/**
 * Compile Markdown and MDX route modules with Ferromark and Ferriki. `route` tells, for a route
 * file, the URL of the page's Markdown file, if the build writes one, and the binding of a
 * generated publication post.
 */
export function createMdxPlugin(
  markdownConfig: ArdoConfig["markdown"],
  route?: (filePath: string) => RouteContext
): Plugin {
  const configKey = JSON.stringify(markdownConfig ?? null)
  /** The project root, whose persistent build cache keeps compiled routes. */
  let cacheRoot: string | undefined
  let enableRefresh = false
  /** The last compiled source map of each route, so build errors can point at the source. */
  const sourceMaps = new Map<string, { mappings: string }>()
  const routeSourceMap: RouteSourceMaps = (file) => sourceMaps.get(file)
  return {
    enforce: "pre",
    name: ROUTE_SOURCE_MAPS_PLUGIN,
    api: { routeSourceMap },
    configResolved(config) {
      cacheRoot = config.root
      enableRefresh =
        config.command === "serve" &&
        !config.isProduction &&
        config.server?.hmr !== false &&
        config.plugins.some(({ name }) => name === "vite:react-refresh")
    },
    configureServer(server) {
      // Added after Vite's transform middleware, so it frames a route's module errors before Vite
      // reports them. Ardo's page renderer frames its own errors.
      return () => {
        // oxlint-disable-next-line max-params -- Connect knows an error handler by its four parameters.
        server.middlewares.use(((error, _request, _response, next) => {
          frameRouteError(error)
          next(error)
        }) satisfies Connect.ErrorHandleFunction)
      }
    },
    async transform(source, id) {
      const format = getMarkdownFormat(id)
      if (format == null) return

      const sourceName = id.split("?", 1)[0] ?? id
      const context = route?.(sourceName)
      const refresh = enableRefresh && this.environment?.name === "client"
      if (enableRefresh && context?.frontmatterConfig != null) {
        await readSidebarPageFrontmatter(sourceName, context.frontmatterConfig)
      }
      try {
        const compiled = await compileRouteModuleCached(configKey, cacheRoot, {
          prepareImages: context?.prepareImages,
          format,
          markdownConfig,
          pageMarkdownPath: context?.pageMarkdownPath,
          publicationPost: context?.publicationPost,
          refresh,
          source,
          sourceName,
        })
        // The server entry needs the alternate URL for <head>; a client route already
        // passes it to the page data provider, so it needs no extra export.
        sourceMaps.set(sourceName, compiled.map)
        const markdown = compiled.markdownPath
        const code =
          markdown !== undefined && this?.environment?.name === "ssr"
            ? `${compiled.code}\nexport const _ardoMarkdownPath = ${JSON.stringify(markdown)};\n`
            : compiled.code
        return { code: refresh ? refreshRouteModule(code, sourceName) : code, map: compiled.map }
      } finally {
        // Also after a failed image, so that fixing the file compiles this route again.
        for (const dependency of context?.imageDependencies ?? []) this.addWatchFile(dependency)
      }
    },
  }
}

async function compileRouteModuleCached(
  configKey: string,
  cacheRoot: string | undefined,
  input: CompileInput
): Promise<CompiledRouteModule> {
  let prepared: PreparedMdxRoute | undefined
  if (input.prepareImages != null) {
    // Preparing a local image adds an asset to this build, so only a route without one is cached.
    prepared = await prepareMdxRouteWithImages(toMdxRouteInput(input))
    if (Object.keys(prepared.images ?? {}).length > 0) return compileRouteModule(input, prepared)
  }
  // The Markdown file URL depends on site settings, not only on the source, so it is part of the key.
  const key = [
    configKey,
    input.format,
    input.sourceName,
    input.pageMarkdownPath ?? "",
    JSON.stringify(input.publicationPost ?? null),
    input.prepareImages == null ? "" : "images",
    ...(input.refresh ? ["react-refresh-v2"] : []),
  ].join("\0")
  const cached = compiledRoutes.get(key)
  if (cached?.source === input.source) return cached.result

  const result = compileRouteModulePersisted(key, cacheRoot, { input, prepared })
  compiledRoutes.set(key, { result, source: input.source })
  try {
    return await result
  } catch (error) {
    if (compiledRoutes.get(key)?.result === result) compiledRoutes.delete(key)
    throw error
  }
}

/** A route without local images depends only on its key and source, so a rebuild can reuse it. */
async function compileRouteModulePersisted(
  key: string,
  cacheRoot: string | undefined,
  { input, prepared }: { input: CompileInput; prepared: PreparedMdxRoute | undefined }
): Promise<CompiledRouteModule> {
  const cache = cacheRoot == null ? undefined : getBuildCache(cacheRoot)
  const entry = buildCacheKey("compiled-route", "markdown-page-path-v3", key, input.source)
  const cached = cache?.read<CompiledRouteModule>("compiled-route", entry)
  if (cached != null) return cached
  const fallbacks = countFallbacks()
  const compiled = await compileRouteModule(input, prepared)
  // A fallback may be transient, like a failed download; a failed diagram warns on every build.
  if (countFallbacks() === fallbacks) cache?.write("compiled-route", entry, compiled)
  return compiled
}

async function compileRouteModule(input: CompileInput, prepared?: PreparedMdxRoute) {
  const module = await compileMdxRouteModuleWithCode(toMdxRouteInput(input), prepared)
  const transformed = await transformWithOxc(
    module.code,
    input.sourceName,
    {
      jsx: { runtime: "automatic", ...(input.refresh ? { refresh: true } : {}) },
      lang: "jsx",
      sourcemap: true,
      sourceType: "module",
    },
    module.map
  )
  return {
    code: transformed.code,
    map: transformed.map ?? module.map,
    markdownPath: module.markdownPath,
  }
}

/** React Refresh treats generated page data differently from authored module exports. */
function refreshRouteModule(code: string, id: string): string {
  return `${code}
if (import.meta.hot) {
  const routeId = ${JSON.stringify(id)};
  // Ferromark's wrapper renders this lowercase helper as a component. Oxc only
  // registers capitalized components automatically.
  if (typeof _createMdxContent === "function") $RefreshReg$(_createMdxContent, "_createMdxContent");
  const exportsForRefresh = (value) => Object.fromEntries(
    Object.entries(value).filter(([name]) => !["frontmatter", "handle", "meta", "toc"].includes(name))
  );
  _ardoRefresh.__hmr_import(import.meta.url).then((current) => {
    const previous = exportsForRefresh(current);
    _ardoRefresh.registerExportsForReactRefresh(routeId, previous);
    import.meta.hot.accept((next) => {
      if (!next) return;
      if (!window.$RefreshReg$) {
        import.meta.hot.invalidate();
        return;
      }
      const message = _ardoRefresh.validateRefreshBoundaryAndEnqueueUpdate(routeId, previous, exportsForRefresh(next));
      if (message) import.meta.hot.invalidate(message);
    });
  });
}
import * as _ardoRefresh from "/@react-refresh";
function $RefreshReg$(type, name) { _ardoRefresh.register(type, ${JSON.stringify(`${id} `)} + name); }
function $RefreshSig$() { return _ardoRefresh.createSignatureFunctionForTransform(); }
`
}

function toMdxRouteInput({ sourceName, ...input }: CompileInput): MdxRouteInput {
  return { ...input, id: sourceName }
}

function getMarkdownFormat(id: string): NativeMarkdownFormat | undefined {
  const [path = id, query = ""] = id.split("?", 2)
  if (query.split("&").some((parameter) => parameter === "raw" || parameter === "url")) {
    return undefined
  }
  if (path.endsWith(".mdx")) return "mdx"
  if (path.endsWith(".md")) return "md"
  return undefined
}
