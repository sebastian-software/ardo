import type { Plugin, PreviewServer, ResolvedConfig as ViteResolvedConfig, UserConfig } from "vite"

import { constants } from "node:fs"
import { access, stat } from "node:fs/promises"
import path from "node:path"

import type { ResolvedConfig } from "../config/types"

import { getDefaultLocaleId } from "../config/i18n"
import { getCurrentVersion } from "../config/versioning"
import { getBuildCache, pruneBuildCache } from "./build-cache"
import { getVersioningRedirects } from "./build-versioning"
import type { ImageSession } from "./image-session"
import { createDevAgentOutputsMiddleware, type DevAgentState } from "./dev-agent-outputs"
import { createDevRenderMiddleware } from "./dev-render"
import { configureStaticPreview } from "./preview-static"
import { scanRoutesSync } from "./routes-core"
import { VIRTUAL_ENTRY_CLIENT_ID, VIRTUAL_ENTRY_SERVER_ID } from "./routes-plugin"
import { checkSiteLinks, prerenderSite, resolvePageDirectory } from "./static-site"
import { assertOutputDirectory } from "../config/validation"
import { snapshotBuild } from "./snapshot-build"
import { createLinkCheckSources } from "./link-check-sources"
import type { MarkdownLinkState } from "./markdown-links-plugin"
import { readRouteManifest, scanStaticRouteManifest } from "./virtual-modules"

const REACT_MODULES = /[\\/]node_modules[\\/](?:react|react-dom|scheduler)[\\/]/u

export type StaticSiteState = DevAgentState &
  MarkdownLinkState & {
    deploymentBase?: string
    imageSession?: ImageSession
    outDir?: string
  }

/** The client and server builds; a project's own output settings take precedence. */
function staticEnvironments(userConfig: UserConfig, buildDir: string): UserConfig["environments"] {
  const environments = userConfig.environments
  return {
    client: {
      build: {
        emptyOutDir:
          environments?.client?.build?.emptyOutDir ?? userConfig.build?.emptyOutDir ?? true,
        manifest: true,
        outDir: path.join(buildDir, "client"),
        rolldownOptions: {
          input: VIRTUAL_ENTRY_CLIENT_ID,
          // React gets its own chunk. The entry also carries the site config,
          // build time, and the logical path of every route, so it changes
          // with every build; returning readers keep React cached until its
          // version changes. Page loaders live in their own lazy chunk.
          output: { codeSplitting: { groups: [{ name: "react", test: REACT_MODULES }] } },
        },
      },
    },
    ssr: {
      build: {
        emptyOutDir: environments?.ssr?.build?.emptyOutDir ?? userConfig.build?.emptyOutDir ?? true,
        // A separate SSR config never emits assets; keep that with the shared config.
        emitAssets:
          environments?.ssr?.build?.emitAssets ?? userConfig.build?.ssrEmitAssets ?? false,
        outDir: path.join(buildDir, "server"),
        rolldownOptions: { input: { index: VIRTUAL_ENTRY_SERVER_ID } },
      },
    },
  }
}

/** Reject build folders that overlap the public or routes folder. */
function assertBuildFolders(config: ViteResolvedConfig, state: StaticSiteState): void {
  // The main plugin has resolved the routes folder by now.
  assertOutputDirectory({
    root: config.root,
    outDir: state.outDir ?? "build",
    environmentOutDirs: Object.fromEntries(
      Object.entries(config.environments ?? {}).map(([name, environment]) => [
        name,
        environment.build.outDir,
      ])
    ),
    publicDir: config.publicDir,
    routesDir: state.routesDir,
  })
}

/**
 * Build the site as static HTML: a client and a server build, then one HTML
 * file per route and a check of every internal link. In development, the same
 * renderer answers page requests.
 */
export function createStaticSitePlugin(state: StaticSiteState): Plugin {
  let viteConfig: undefined | ViteResolvedConfig

  return {
    name: "ardo:static-site",
    config(userConfig, env) {
      const root = path.resolve(userConfig.root ?? process.cwd())
      return {
        // Ardo renders pages itself; the preview serves the written HTML files.
        appType: env.isPreview === true ? "mpa" : "custom",
        // One config for both environments: Vite otherwise resolves it again for each
        // environment, which repeats every plugin's config work, Ardo's route scan included.
        builder: { sharedConfigBuild: userConfig.builder?.sharedConfigBuild ?? true },
        environments: staticEnvironments(userConfig, path.resolve(root, state.outDir ?? "build")),
      }
    },
    configResolved(config) {
      viteConfig = config
      assertBuildFolders(config, state)
    },
    buildApp: {
      async handler(builder) {
        const { client, ssr } = builder.environments
        if (client == null || ssr == null || viteConfig == null) return
        scanRoutesSync({ dir: state.routesDir, rootDir: state.routesDir })
        // Surface parser errors once, before both the page module and search index read its source.
        const config = state.resolvedConfig
        if (config != null) await readRouteManifest(state, config)
        await builder.build(client)
        await builder.build(ssr)
        const clientDir = path.resolve(viteConfig.root, client.config.build.outDir)
        const serverDir = path.resolve(viteConfig.root, ssr.config.build.outDir)
        await prerenderSite({
          assetsDir: client.config.build.assetsDir,
          base: viteConfig.base,
          clientDir,
          deploymentBase: state.deploymentBase ?? viteConfig.base,
          logger: viteConfig.logger,
          rootAssets: [...(state.imageSession?.assets.keys() ?? [])],
          serverEntry: path.join(serverDir, "index.js"),
          snapshot: snapshotBuild(config, serverDir),
        })
        if (config != null) {
          await checkSiteLinks({
            deploymentBase: state.deploymentBase ?? viteConfig.base,
            clientDir,
            linkCheck: config.linkCheck,
            logger: viteConfig.logger,
            siteUrl: config.siteUrl,
            ...(config.linkCheck.enabled === false
              ? {}
              : {
                  sources: createLinkCheckSources(
                    await readRouteManifest(state, config),
                    config,
                    state.markdownLinks
                  ),
                }),
            versioning: config.versioning,
          })
          // A complete build used every current entry; drop those of changed or removed sources.
          pruneBuildCache(getBuildCache(config.root))
        }
      },
    },
    async configurePreviewServer(server) {
      await assertPreviewEntry(server, state.resolvedConfig)
      return configureStaticPreview(server, state.resolvedConfig?.trailingSlash)
    },
    configureServer(server) {
      server.middlewares.use(createDevAgentOutputsMiddleware(state))
      // Runs after Vite's own middleware, so modules and public files win.
      return () => {
        const config = state.resolvedConfig
        server.middlewares.use((request, response, next) => {
          const pathname = new URL(request.originalUrl ?? request.url ?? "/", "http://ardo.invalid")
            .pathname
          void getDevVersionRedirect(pathname, config, state.routesDir)
            .then((redirect) => {
              if (redirect == null) return next()
              response.statusCode = 302
              response.setHeader("Location", redirect.to)
              response.end()
            })
            .catch(next)
        })
        server.middlewares.use(createDevRenderMiddleware(server, state.routesDir, config))
      }
    },
  }
}

async function getDevVersionRedirect(
  pathname: string,
  config: ResolvedConfig | undefined,
  routesDir: string
): Promise<{ from: string; to: string } | undefined> {
  if (config == null) return
  const versioning = config.versioning
  const version = versioning === false ? undefined : getCurrentVersion(versioning)
  const locales = config.i18n === false ? [] : config.i18n.locales.map((locale) => locale.id)
  const roots =
    version == null ? [] : [version.path, ...locales.map((locale) => `${version.path}${locale}/`)]
  const entries =
    versioning !== false &&
    versioning.directories != null &&
    roots.some((root) => root.replace(/\/$/u, "") === pathname.replace(/\/$/u, ""))
      ? await scanStaticRouteManifest(routesDir, config)
      : []
  return getVersioningRedirects(config, entries).find(
    (entry) =>
      pathname.replace(/\/$/u, "") ===
      (entry.from.startsWith(config.deploymentBase)
        ? entry.from
        : `${config.deploymentBase.replace(/\/$/u, "")}${entry.from}`
      ).replace(/\/$/u, "")
  )
}

/** Validate the configured home, which may live below a version and locale prefix. */
async function assertPreviewEntry(
  server: PreviewServer,
  config: ResolvedConfig | undefined
): Promise<void> {
  const clientDir = path.resolve(server.config.root, server.config.build.outDir)
  if (await isReadableFile(path.join(clientDir, "index.html"))) return
  const pageDir =
    config == null ? clientDir : resolvePageDirectory(clientDir, config.base, config.deploymentBase)
  const locale = getDefaultLocaleId(config?.i18n ?? false)
  const entry = path.join(pageDir, locale ?? "", "index.html")
  if (!(await isReadableFile(entry))) {
    throw new Error(
      `No index.html found for the configured home page at ${entry}. Add a home route such as app/routes/home.tsx, then run "ardo build" before "ardo preview".`
    )
  }
}

async function isReadableFile(file: string): Promise<boolean> {
  try {
    const entryStat = await stat(file)
    if (!entryStat.isFile()) return false
    await access(file, constants.R_OK)
    return true
  } catch {
    return false
  }
}
