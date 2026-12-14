import path from "node:path"
import type { Plugin } from "vite"

import type { OpenApiConfig } from "../config/types"

import { generateOpenApiDocs, openApiSpecMediaType, type OpenApiSpecAsset } from "./openapi"
import { resolveRoutesDir } from "./path-utils"

export type OpenApiPluginState = { openApiSpec?: OpenApiSpecAsset }

export function createOpenApiPlugin(
  config: OpenApiConfig,
  routesDirOption: string | undefined,
  state: OpenApiPluginState
): Plugin {
  let root = process.cwd()
  let generated = false
  return {
    name: "ardo:openapi",
    async config(userConfig, env) {
      root = userConfig.root ?? root
      // Preview serves an existing build and must not rewrite its sources.
      if (env.isSsrBuild || env.isPreview || generated) return
      generated = true
      const routesDir = resolveRoutesDir(root, routesDirOption)
      const { spec } = await generateOpenApiDocs({ config, root, routesDir })
      state.openApiSpec = spec
    },
    configureServer(server) {
      const specPath = path.resolve(root, config.spec)
      const routesDir = resolveRoutesDir(root, routesDirOption)
      let queue = Promise.resolve()
      server.middlewares.use((request, response, next) => {
        const spec = state.openApiSpec
        if (
          spec == null ||
          (request.method !== "GET" && request.method !== "HEAD") ||
          request.url?.split("?", 1)[0] !== `${server.config.base}${spec.fileName}`
        )
          return next()
        response.setHeader("Content-Type", `${openApiSpecMediaType(spec.fileName)}; charset=utf-8`)
        response.end(request.method === "HEAD" ? undefined : spec.source)
      })
      server.watcher.add(specPath)
      // A deleted spec keeps the last generated pages; recreating it regenerates them.
      const regenerate = (file: string) => {
        if (path.resolve(file) !== specPath) return
        queue = queue.then(async () => {
          try {
            const { spec } = await generateOpenApiDocs({
              config,
              incremental: true,
              root,
              routesDir,
            })
            state.openApiSpec = spec
          } catch (error) {
            server.config.logger.error(
              `[ardo] OpenAPI reference regeneration failed: ${error instanceof Error ? error.message : String(error)}`
            )
          }
        })
      }
      server.watcher.on("add", regenerate).on("change", regenerate)
    },
  }
}
