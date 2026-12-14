import react from "@vitejs/plugin-react"
import { mergeConfig, type Plugin, type UserConfig } from "vite"

import type { ArdoConfig, ProjectMeta, ResolvedConfig } from "../config/types"
import type { CollectionsConfig } from "../config/collections"
import type { ArdoPluginOptions, SiteConfigOptions } from "./plugin-options"

import { reportPinnedBuildTime, resolvePinnedBuildTime } from "../config/build-time"
import { resolveImagesConfig } from "../config/images"
import { resolveConfig } from "../config/index"
import { validateMarkdownTheme } from "../markdown/ferriki"
import { validateArdoOptionNames } from "../config/plugin-options"
import { createAgentOutputs } from "./agent-outputs"
import { addApiPlugin, apiOutputDirectories } from "./api-plugin"
import { normalizeViteBaseForArdo } from "./base"
import { createBuildOutputAssets, reportBuildOutputNotices } from "./build-outputs"
import { ardoCodeBlockPlugin } from "./codeblock-plugin"
import { createCollectionContentSources } from "./collections"
import { createContentSourcePlugin } from "./content-sources-plugin"
import { reportFrontmatterDiagnostics } from "./frontmatter-diagnostics"
import { assertSourceRoot, readGitFileTimestamps, sourceHistoryDirectory } from "./git-utils"
import { reportLocalizedRouteDiagnostics } from "./i18n-routes"
import { createIconsPlugin } from "./icons"
import { runArdoLifecyclePhase } from "./lifecycle"
import { findArdoPackageRoot } from "./managed-runtime"
import { createRuntimeBoundaryPlugins } from "./managed-runtime-plugin"
import { transformMarkdownMeta } from "./markdown-meta"
import { createImageSession, createImagesPlugin } from "./image-session"
import { imageTransformPlugin } from "./image-transform"
import { pageImagesContext } from "./page-images"
import { createMarkdownLinksPlugin, type MarkdownLinkState } from "./markdown-links-plugin"
import { createMdxPlugin } from "./mdx-plugin"
import { createOpenApiPlugin, type OpenApiPluginState } from "./openapi-plugin"
import { resolvePageMarkdownPath } from "./page-markdown"
import { isPathInsideDirectory, normalizePath, resolveRoutesDir } from "./path-utils"
import { createPublicationPlugin, type PublicationSite } from "./publication-plugin"
import { readProjectMeta } from "./project-meta"
import { defineProjectStateReader } from "./project-state"
import { ardoRoutesPlugin, checkRoutesOption } from "./routes-plugin"
import { createStaticSitePlugin } from "./static-site-plugin"
import { resolveVersionedMainBase, resolveVersionedPreviewBase } from "./versioning"
import { createVirtualModuleHooks, readRouteManifest, type RouteScan } from "./virtual-modules"
import { configureVirtualModuleInvalidation } from "./virtual-module-invalidation"
import { createVanillaExtractPlugins } from "./vanilla-extract-plugin"
import { createViteDefaults } from "./vite-defaults"

type PluginState = Pick<PublicationSite, "publicationPost" | "imageSession" | "publicDir"> &
  MarkdownLinkState &
  OpenApiPluginState & {
    /** The pinned build moment in canonical ISO form; absent when `buildTime` is not configured. */
    buildTime?: string
    collections?: CollectionsConfig
    deploymentBase?: string
    outDir?: string
    previewBase?: string
    /** Generated API and OpenAPI folders, which `llms.txt` links by their index. */
    referenceDirs: string[]
    routeScan?: RouteScan
  }

type MainPluginOptions = {
  siteConfig: SiteConfigOptions
  routesDirOption: string | undefined
}

export type { ArdoPluginOptions } from "./plugin-options"

export function ardoPlugin(options: ArdoPluginOptions = {}): Plugin[] {
  const {
    content,
    collections,
    publication,
    icons,
    openapi,
    routes,
    api,
    routesDir: routesDirOption,
    ...siteConfig
  } = validateArdoOptionNames(options)
  const buildTime = resolvePinnedBuildTime(siteConfig.buildTime)
  const imageSession = createImageSession()
  const contentSources = [...(content ?? []), ...createCollectionContentSources(collections)]
  const state: PluginState = {
    imageSession,
    ...(buildTime === undefined ? {} : { buildTime }),
    collections,
    outDir: siteConfig.outDir,
    referenceDirs: [
      ...apiOutputDirectories(api),
      ...(openapi == null ? [] : [openapi.out ?? "api"]),
    ],
    routesDir: resolveRoutesDir(process.cwd(), routesDirOption),
  }
  const plugins: Plugin[] = [
    createMainPlugin(state, {
      siteConfig: { ...siteConfig, ...(openapi == null ? {} : { openapi }) },
      routesDirOption,
    }),
    createImagesPlugin(
      imageSession,
      () => state.resolvedConfig?.deploymentBase,
      resolveImagesConfig(siteConfig.images, publication?.images)
    ),
    ...(publication == null ? [] : [createPublicationPlugin(publication, state)]),
    createStaticSitePlugin(state),
    ...createRuntimeBoundaryPlugins(),
  ]
  if (openapi != null) plugins.unshift(createOpenApiPlugin(openapi, routesDirOption, state))
  plugins.push(...createIconsPlugin(icons, state))
  addContentSourcePlugin(plugins, contentSources, routesDirOption)
  checkRoutesOption(routes)
  plugins.push(ardoRoutesPlugin({ routesDir: routesDirOption }, state))
  addApiPlugin(plugins, { api, routesDirOption, i18n: siteConfig.i18n })

  plugins.push(
    ardoCodeBlockPlugin(siteConfig.markdown),
    imageTransformPlugin(),
    createMarkdownLinksPlugin(state, contentSources),
    createMdxPlugin(siteConfig.markdown, (filePath) => ({
      frontmatterConfig: isPathInsideDirectory(filePath, state.routesDir)
        ? state.resolvedConfig?.markdown
        : undefined,
      pageMarkdownPath: resolvePageMarkdownPath({
        command: state.command,
        config: state.resolvedConfig,
        filePath,
        routesDir: state.routesDir,
      }),
      publicationPost: state.publicationPost?.(filePath),
      ...pageImagesContext({
        state,
        file: filePath,
        options: siteConfig.images,
        legacy: publication?.images,
        session: imageSession,
        content: contentSources,
      }),
    }))
  )
  plugins.push(...createVanillaExtractPlugins(), ...createReactPlugins())

  return plugins
}

/**
 * React with React Compiler, which memoizes the project's components in the
 * client build through Oxc's native port (`oxc-transform-react`). Ardo's own
 * package stays excluded like any installed dependency, also when a workspace
 * links it from outside `node_modules`, so every site ships the same UI code.
 */
function createReactPlugins(): Plugin[] {
  const ardoRoot = normalizePath(findArdoPackageRoot()).replaceAll(/[.*+?^${}()|[\]\\]/gu, "\\$&")
  return react({
    compiler: true,
    exclude: [/\/node_modules\//u, new RegExp(`^${ardoRoot}/`, "u")],
  })
}

function addContentSourcePlugin(
  plugins: Plugin[],
  content: ArdoPluginOptions["content"],
  routesDirOption: string | undefined
): void {
  if (content == null || content.length === 0) {
    return
  }

  plugins.push(
    createContentSourcePlugin(content, {
      root: process.cwd(),
      routesDirOption,
    })
  )
}

function createMainPlugin(state: PluginState, options: MainPluginOptions): Plugin {
  const plugin: Plugin = {
    name: "ardo",
    enforce: "pre",
    config(userConfig, env): UserConfig {
      const mainConfig = createMainConfig(state, {
        userConfig,
        command: env.isPreview ? "build" : env.command,
        isPreview: env.isPreview === true,
        siteConfig: options.siteConfig,
        routesDirOption: options.routesDirOption,
      })
      // Report only a configuration that resolved, so a failing one does not print the pinned
      // line first. Preview serves an existing build, so nothing is built at the pinned moment.
      if (state.buildTime !== undefined && env.isPreview !== true) {
        reportPinnedBuildTime(state.buildTime)
      }
      return mainConfig
    },
    configResolved(config) {
      state.command = config.command
      state.publicDir = config.publicDir
      state.routesDir = resolveRoutesDir(config.root, options.routesDirOption)
      state.resolvedConfig = resolveArdoConfig({
        root: config.root,
        siteConfig: options.siteConfig,
        viteBase: config.base,
        deploymentBaseOverride: state.deploymentBase,
        buildTime: state.buildTime,
      })
      assertSourceRoot(state.resolvedConfig)
      return validateMarkdownTheme(options.siteConfig.markdown?.theme)
    },
    ...createVirtualModuleHooks(state),
    transform: {
      // Runs after Ferromark has compiled the route and declared its frontmatter.
      order: "post",
      handler(code, id) {
        return transformMarkdownMeta(code, id, state)
      },
    },
    configureServer(server) {
      configureVirtualModuleInvalidation(server, state)
    },
    async generateBundle() {
      if (this.environment.name !== "client" || state.resolvedConfig == null) return

      const resolvedConfig = state.resolvedConfig
      const manifest = await runArdoLifecyclePhase("metadata:scan", async () =>
        readRouteManifest(state, resolvedConfig)
      )
      reportLocalizedRouteDiagnostics(this, manifest, resolvedConfig)
      reportFrontmatterDiagnostics(this, manifest, resolvedConfig)
      reportBuildOutputNotices(this, resolvedConfig)
      // Sitemap dates; the route table of the server build reuses the same read.
      const commits = await readGitFileTimestamps(
        sourceHistoryDirectory(state.routesDir, resolvedConfig)
      )
      await runArdoLifecyclePhase("outputs:emit", () => {
        const agent = createAgentOutputs(manifest, resolvedConfig, state.openApiSpec?.fileName)
        if (agent.warnings.length > 0) {
          this.warn(
            `[ardo] Agent Skills were skipped:\n${agent.warnings.map((warning) => `- ${warning}`).join("\n")}`
          )
        }
        for (const notice of agent.notices) {
          console.log(notice)
        }
        for (const asset of [
          // The state carries referenceDirs for llms.txt and routesDir for sitemap dates.
          ...createBuildOutputAssets(manifest, resolvedConfig, { ...state, commits, agent }),
          ...agent.assets,
        ]) {
          this.emitFile({ type: "asset", fileName: asset.fileName, source: asset.source })
        }
      })
    },
  }
  defineProjectStateReader(plugin, () =>
    state.resolvedConfig == null
      ? undefined
      : { resolvedConfig: state.resolvedConfig, routesDir: state.routesDir }
  )
  return plugin
}

function createMainConfig(
  state: PluginState,
  input: {
    command: string
    isPreview: boolean
    siteConfig: SiteConfigOptions
    routesDirOption: string | undefined
    userConfig: UserConfig
  }
): UserConfig {
  const { command, isPreview, siteConfig, routesDirOption, userConfig } = input
  const root = userConfig.root ?? process.cwd()
  state.routesDir = resolveRoutesDir(root, routesDirOption)
  const config = createViteDefaults(userConfig, state.buildTime)

  const baseResult = resolveVersionedMainBase({
    command,
    siteConfig,
    root,
    userBase: userConfig.base,
  })
  state.deploymentBase = baseResult.deploymentBase
  state.previewBase = resolveVersionedPreviewBase({
    deploymentBase: baseResult.deploymentBase,
    versioning: siteConfig.versioning,
    userBase: userConfig.base,
    viteBase: siteConfig.vite?.base,
  })
  if (baseResult.viteBase != null && userConfig.base == null) {
    config.base = isPreview ? (state.previewBase ?? baseResult.viteBase) : baseResult.viteBase
  }
  for (const message of baseResult.logMessages) {
    console.log(message)
  }

  return siteConfig.vite == null ? config : mergeConfig(config, siteConfig.vite)
}

function resolveArdoConfig({
  root,
  siteConfig,
  viteBase,
  deploymentBaseOverride,
  buildTime,
}: {
  buildTime: string | undefined
  deploymentBaseOverride: string | undefined
  siteConfig: SiteConfigOptions
  root: string
  viteBase: string
}): ResolvedConfig {
  const project: ProjectMeta = { ...readProjectMeta(root), ...siteConfig.project }
  const deploymentBase =
    deploymentBaseOverride ?? siteConfig.base ?? normalizeViteBaseForArdo(viteBase)
  const configWithDefaults: ArdoConfig = {
    // A site without a title is named after its package before Ardo itself.
    title: siteConfig.title ?? (project.name || "Ardo"),
    description: siteConfig.description ?? "Documentation powered by Ardo",
  }

  return resolveConfig(
    {
      ...configWithDefaults,
      ...siteConfig,
      base: deploymentBase,
      project,
      // The plugin validated and canonicalized the moment, so every instance agrees on it.
      ...(buildTime === undefined ? {} : { buildTime }),
    },
    root
  )
}
