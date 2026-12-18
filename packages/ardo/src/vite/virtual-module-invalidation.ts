import type { ViteDevServer } from "vite"
import type { ResolvedConfig } from "../config/types"
import type { ArdoVirtualModuleState } from "./virtual-modules"
import { isPathInsideDirectory, normalizePath } from "./path-utils"
import { isInsideLinkedDirectory } from "./route-directories"
import { refreshSidebarFrontmatter } from "./sidebar-frontmatter"
import {
  RESOLVED_IDS,
  VIRTUAL_COLLECTIONS_ID,
  VIRTUAL_GENERATED_SIDEBARS_ID,
  VIRTUAL_MARKDOWN_PAGES_ID,
  VIRTUAL_SEARCH_HEADINGS_ID,
  VIRTUAL_SEARCH_ID,
  VIRTUAL_SEARCH_TEXT_ID,
} from "./virtual-modules"

export function configureVirtualModuleInvalidation(
  server: ViteDevServer,
  state: Pick<ArdoVirtualModuleState, "devSearchScan" | "resolvedConfig" | "routesDir">
): void {
  server.watcher.add(state.routesDir)

  // A new or removed page changes the sidebars; an edit only when it changes their fields.
  const handleFileSetChange = (changedPath: string) => {
    if (!shouldInvalidateRouteVirtualModules(changedPath, state.routesDir)) return
    state.devSearchScan = undefined
    invalidateVirtualModules(server, state.resolvedConfig, { sidebars: true })
    server.ws.send({ type: "full-reload" })
  }
  const handleEdit = (changedPath: string) => {
    if (!shouldInvalidateRouteVirtualModules(changedPath, state.routesDir)) return
    state.devSearchScan = undefined
    const { metadata, sidebar } = refreshSidebarFrontmatter(
      changedPath,
      state.resolvedConfig?.markdown
    )
    invalidateVirtualModules(server, state.resolvedConfig, { sidebars: sidebar })
    if (metadata || sidebar) server.ws.send({ type: "full-reload" })
  }

  server.watcher.on("add", handleFileSetChange)
  server.watcher.on("change", handleEdit)
  server.watcher.on("unlink", handleFileSetChange)
}

function shouldInvalidateRouteVirtualModules(changedPath: string, routesDir: string): boolean {
  const normalizedPath = normalizePath(changedPath)
  return (
    isPathInsideDirectory(normalizedPath, routesDir) &&
    (normalizedPath.endsWith(".md") || normalizedPath.endsWith(".mdx")) &&
    // Route scans skip linked folders, so their files change no page or sidebar.
    !isInsideLinkedDirectory(changedPath, routesDir)
  )
}

function invalidateVirtualModules(
  server: ViteDevServer,
  config: ResolvedConfig | undefined,
  { sidebars }: { sidebars: boolean }
): void {
  const virtualIds = [
    RESOLVED_IDS[VIRTUAL_COLLECTIONS_ID],
    ...(sidebars ? [RESOLVED_IDS[VIRTUAL_GENERATED_SIDEBARS_ID]] : []),
    RESOLVED_IDS[VIRTUAL_SEARCH_ID],
    RESOLVED_IDS[VIRTUAL_SEARCH_HEADINGS_ID],
    RESOLVED_IDS[VIRTUAL_MARKDOWN_PAGES_ID],
    ...(config?.i18n === false || config?.i18n == null
      ? []
      : config.i18n.locales.flatMap(({ id }) =>
          [VIRTUAL_SEARCH_ID, VIRTUAL_SEARCH_HEADINGS_ID].map(
            (search) => `${RESOLVED_IDS[search]}?locale=${encodeURIComponent(id)}`
          )
        )),
  ]

  // Each section's generated sidebar and each search text shard is its own module.
  const modulePrefixes = [
    `\0${VIRTUAL_SEARCH_TEXT_ID}?`,
    ...(sidebars ? [`${RESOLVED_IDS[VIRTUAL_GENERATED_SIDEBARS_ID]}?`] : []),
  ]
  for (const environment of Object.values(server.environments)) {
    const { moduleGraph } = environment
    const sectionIds = [...moduleGraph.idToModuleMap.keys()].filter((id) =>
      modulePrefixes.some((prefix) => id.startsWith(prefix))
    )
    for (const id of [...virtualIds, ...sectionIds]) {
      const module = moduleGraph.getModuleById(id)
      if (module != null) moduleGraph.invalidateModule(module)
    }
  }
}
