import type { Plugin } from "vite"

import path from "node:path"

import type { ContentSourceMapping } from "./content-sources"

import { materializeContentSourceFiles, materializeContentSources } from "./content-sources"
import { runArdoLifecyclePhase } from "./lifecycle"
import { resolveRoutesDir } from "./path-utils"

export function createContentSourcePlugin(
  sources: ContentSourceMapping[],
  options: { root: string; routesDirOption: string | undefined }
): Plugin {
  let root = options.root
  let routesDir = resolveRoutesDir(root, options.routesDirOption)
  let didMaterializeDuringConfig = false
  /** Environments whose first build already uses the materialization from `config`. */
  const startedEnvironments = new Set<string>()
  let queuedMaterialization: Promise<void> = Promise.resolve()
  /** Source files changed since the queued run started; one run handles them all. */
  const pendingFiles = new Set<string>()
  let pendingFullSync = false

  async function materializeAndWriteRoutes(): Promise<void> {
    await runArdoLifecyclePhase("content-sources:materialize", async () =>
      materializeContentSources({ root, routesDir, sources })
    )
  }

  async function materializePending(): Promise<void> {
    const filePaths = [...pendingFiles]
    const fullSync = pendingFullSync
    pendingFiles.clear()
    pendingFullSync = false
    if (fullSync) {
      await materializeAndWriteRoutes()
    } else if (filePaths.length > 0) {
      await materializeContentSourceFiles({ filePaths, root, routesDir, sources })
    }
  }

  function queueMaterialization(onError: (error: unknown) => void): void {
    queuedMaterialization = queuedMaterialization
      .catch(() => {
        // Keep later watcher events from being pinned behind an earlier failure.
      })
      .then(materializePending)
    void queuedMaterialization.catch(onError)
  }

  return {
    name: "ardo:content-sources",
    enforce: "pre",
    async config(userConfig) {
      root = userConfig.root ?? root
      routesDir = resolveRoutesDir(root, options.routesDirOption)
      await materializeAndWriteRoutes()
      didMaterializeDuringConfig = true
      startedEnvironments.clear()
    },
    configResolved(config) {
      root = config.root
      routesDir = resolveRoutesDir(root, options.routesDirOption)
    },
    async buildStart() {
      // `config` runs once, and each environment (client, then SSR) starts its own build from it.
      // Only a later start, such as a watch rebuild, materializes again.
      const environment = this.environment.name
      if (didMaterializeDuringConfig && !startedEnvironments.has(environment)) {
        startedEnvironments.add(environment)
        return
      }
      await materializeAndWriteRoutes()
    },
    configureServer(server) {
      for (const source of sources) {
        server.watcher.add(path.resolve(root, source.from))
      }

      const reportError = (error: unknown) => {
        server.config.logger.error(
          `[ardo] Failed to materialize content sources: ${formatUnknownError(error)}`
        )
      }
      // Rewrite only the route of the changed file, and only when it differs, so one source edit
      // is one route change, one invalidation and one reload.
      const handleChange = (changedPath: string) => {
        if (!shouldHandleSourceChange(changedPath, root, sources)) return
        pendingFiles.add(changedPath)
        queueMaterialization(reportError)
      }
      // A removed folder may not report each file inside it; compare the whole target instead.
      const handleDirectoryRemoval = (changedPath: string) => {
        if (!isInsideSource(changedPath, root, sources)) return
        pendingFullSync = true
        queueMaterialization(reportError)
      }

      server.watcher.on("add", handleChange)
      server.watcher.on("change", handleChange)
      server.watcher.on("unlink", handleChange)
      server.watcher.on("unlinkDir", handleDirectoryRemoval)
    },
  }
}

function shouldHandleSourceChange(
  changedPath: string,
  root: string,
  sources: ContentSourceMapping[]
): boolean {
  return isMarkdownFile(changedPath) && isInsideSource(changedPath, root, sources)
}

function isInsideSource(
  changedPath: string,
  root: string,
  sources: ContentSourceMapping[]
): boolean {
  return sources.some((source) => isPathInside(changedPath, path.resolve(root, source.from)))
}

function isPathInside(filePath: string, directoryPath: string): boolean {
  const relativePath = path.relative(directoryPath, filePath)
  return relativePath === "" || (!relativePath.startsWith("..") && !path.isAbsolute(relativePath))
}

function isMarkdownFile(filePath: string): boolean {
  return filePath.endsWith(".md") || filePath.endsWith(".mdx")
}

function formatUnknownError(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
