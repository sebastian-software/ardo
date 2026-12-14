import type { Connect } from "vite"

import type { ResolvedConfig } from "../config/types"
import type { MarkdownLinkState } from "./markdown-links-plugin"
import type { OpenApiPluginState } from "./openapi-plugin"
import type { ArdoVirtualModuleState } from "./virtual-modules"

import { AGENT_DISCOVERY_FILE_NAMES } from "./agent-discovery"
import { createAgentOutputs } from "./agent-outputs"
import { AGENT_SKILLS_INDEX_PATH, AGENT_SKILLS_PATH } from "./agent-skills"
import { generateRobots, type BuildOutputAsset } from "./build-outputs"
import { hasPageMarkdownFiles } from "./llms-pages"
import { createLlmsTextAssets, getLlmsAssetNames, type LlmsTextOptions } from "./llms-text"
import { toAbsoluteUrl } from "./route-identity"
import { readRouteManifest } from "./virtual-modules"

export type DevAgentState = ArdoVirtualModuleState &
  Pick<MarkdownLinkState, "contentRoutes"> &
  Pick<LlmsTextOptions, "referenceDirs"> &
  OpenApiPluginState

/** Serve build exports from the deployment base before Vite strips its own (possibly versioned) base. */
export function createDevAgentOutputsMiddleware(state: DevAgentState): Connect.NextHandleFunction {
  return (request, response, next) => {
    const config = state.resolvedConfig
    if (config == null || (request.method !== "GET" && request.method !== "HEAD")) return next()
    const fileName = requestFileName(request.originalUrl ?? request.url, config.deploymentBase)
    if (fileName == null) return next()

    void readAsset(state, config, fileName)
      .then((source) => {
        if (source == null) return next()
        response.setHeader("Content-Type", `${mediaType(fileName)}; charset=utf-8`)
        response.setHeader("Cache-Control", "no-store")
        response.end(request.method === "HEAD" ? undefined : source)
      })
      .catch(next)
  }
}

function requestFileName(url: string | undefined, base: string): string | undefined {
  const request = URL.parse(url ?? "/", "http://ardo.invalid")
  if (request?.origin !== "http://ardo.invalid" || request.searchParams.has("import")) return
  try {
    const pathname = decodeURIComponent(request.pathname)
    if (pathname.startsWith(base)) return pathname.slice(base.length)
  } catch {
    // Let Vite handle malformed escapes.
  }
}

async function readAsset(
  state: DevAgentState,
  config: ResolvedConfig,
  fileName: string
): Promise<string | undefined> {
  if (fileName === "robots.txt") {
    return config.seo.robots === false ? undefined : generateRobots(config)
  }

  if (fileName.startsWith(`${AGENT_SKILLS_PATH.slice(1)}/`)) {
    const skills = createAgentOutputs([], config)
    return findSource(skills.assets, fileName)
  }

  const discovery = AGENT_DISCOVERY_FILE_NAMES.includes(fileName)
  if (discovery ? config.agentDiscoveryUrl == null : !isLlmsFile(fileName, config)) return

  // Read current route files on request so edits, additions and deletions are reflected.
  const entries = await readRouteManifest(state, config)
  const { assets } = createAgentOutputs(entries, config, state.openApiSpec?.fileName)
  if (discovery) return findSource(assets, fileName)

  const llms = createLlmsTextAssets(entries, config, {
    contentRoutes: state.contentRoutes,
    referenceDirs: state.referenceDirs,
    openApiSpecUrl:
      state.openApiSpec == null ? undefined : toAbsoluteUrl(state.openApiSpec.fileName, config),
    skillsIndexPublished: assets.some((asset) => `/${asset.fileName}` === AGENT_SKILLS_INDEX_PATH),
    requestedFileName: fileName,
  })
  return findSource(llms, fileName)
}

function findSource(assets: BuildOutputAsset[], fileName: string) {
  return assets.find((asset) => asset.fileName === fileName)?.source
}

function isLlmsFile(fileName: string, config: ResolvedConfig) {
  if (config.seo.llms === false) return false
  if (fileName.endsWith(".md") && hasPageMarkdownFiles(config)) return true
  const { indexFileName, fullFileName, includeFull } = getLlmsAssetNames(config)
  const matches = (name: string) => fileName === name || fileName.endsWith(`/${name}`)
  return matches(indexFileName) || (includeFull && matches(fullFileName))
}

function mediaType(fileName: string): string {
  if (fileName.endsWith(".md")) return "text/markdown"
  if (fileName.endsWith(".json")) return "application/json"
  return "text/plain"
}
