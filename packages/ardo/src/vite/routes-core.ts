import fsSync from "node:fs"
import path from "node:path"

import { foldCase } from "../shared/case-fold"
import { routeFileStem, stripTrailingExtension } from "./path-utils"
import { type DirectoryTrail, enterDirectory, startDirectoryTrail } from "./route-directories"

export type RouteInfo = {
  /** Language of the source file when this URL has no translation. */
  fallbackLocale?: string
  /** Absolute path of the route file */
  filePath: string
  /** File path relative to app directory (e.g., "routes/guide/getting-started.mdx") */
  file: string
  /** True if this is an index route */
  isIndex?: boolean
  /** URL path (e.g., "/guide/getting-started") */
  path: string
}

export function scanRoutesSync(params: { dir: string; rootDir: string }): RouteInfo[] {
  const routes = scanRouteDirectory({ ...params, trail: startDirectoryTrail(params.dir) })
  assertUniqueRoutePaths(routes)
  return routes
}

function scanRouteDirectory({
  dir,
  rootDir,
  trail,
}: {
  dir: string
  rootDir: string
  trail: DirectoryTrail
}): RouteInfo[] {
  const routes: RouteInfo[] = []
  const entries = readDirectoryEntries(dir)

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name)

    const directoryTrail = enterDirectory(entry, fullPath, trail)
    if (directoryTrail != null) {
      routes.push(...scanRouteDirectory({ dir: fullPath, rootDir, trail: directoryTrail }))
      continue
    }

    const route = createRouteInfo({ entryName: entry.name, fullPath, rootDir })
    if (route != null) {
      routes.push(route)
    }
  }

  return routes
}

/**
 * Two route files for one URL overwrite each other. URLs that differ only in letter case collide
 * too: their pages are written to the same file on case-insensitive file systems and hosts.
 */
function assertUniqueRoutePaths(routes: RouteInfo[]): void {
  const routesByPath = new Map<string, RouteInfo[]>()
  for (const route of routes) {
    const key = routeCollisionKey(route.path)
    const group = routesByPath.get(key)
    if (group == null) routesByPath.set(key, [route])
    else group.push(route)
  }
  const collisions = [...routesByPath.values()].filter((group) => group.length > 1)
  if (collisions.length === 0) return

  const details = collisions.map((group) => formatRouteCollision(group)).join("\n")
  throw new Error(`[ardo] Multiple route files resolve to the same URL:\n${details}`)
}

/** URL path without its trailing slash, with letter case and Unicode composition folded. */
function routeCollisionKey(routePath: string): string {
  return foldCase(routePath.replace(/\/$/u, "") || "/")
}

function formatRouteCollision(group: RouteInfo[]): string {
  const paths = group.map((route) => route.path.replace(/\/$/u, "") || "/")
  if (new Set(paths).size === 1) {
    return `- ${paths[0]}\n${group.map((route) => `  - ${route.filePath}`).join("\n")}`
  }
  const files = group.map((route, index) => `  - ${route.filePath} (${paths[index]})`).join("\n")
  return `- ${paths[0]} (URLs that differ only in letter case share one output file)\n${files}`
}

function readDirectoryEntries(dir: string): fsSync.Dirent[] {
  try {
    return fsSync.readdirSync(dir, { withFileTypes: true })
  } catch {
    return []
  }
}

function createRouteInfo(params: {
  entryName: string
  fullPath: string
  rootDir: string
}): null | RouteInfo {
  const { entryName, fullPath, rootDir } = params
  if (!isRouteFile(entryName) || isIgnoredRouteFile(entryName)) {
    return null
  }

  const extension = getRouteExtension(entryName)
  if (extension == null) {
    return null
  }

  const relativePath = path.relative(rootDir, fullPath)
  if (/[#?]/u.test(relativePath)) {
    throw new Error(
      `[ardo] Route file "${fullPath}" contains a URL-reserved character (# or ?). Rename the file or directory to remove these characters.`
    )
  }
  const baseName = stripTrailingExtension(entryName, extension)
  const urlPath = toRoutePath({
    baseName,
    extension,
    relativePath,
  })

  return {
    file: `routes/${relativePath.replaceAll("\\", "/")}`,
    filePath: fullPath,
    isIndex: isIndexRoute(baseName),
    path: urlPath,
  }
}

function isRouteFile(entryName: string): boolean {
  return entryName.endsWith(".md") || entryName.endsWith(".mdx") || entryName.endsWith(".tsx")
}

export function isIgnoredRouteFile(entryName: string): boolean {
  return entryName === "root.tsx" || entryName.startsWith("_")
}

function getRouteExtension(entryName: string): ".md" | ".mdx" | ".tsx" | null {
  if (entryName.endsWith(".mdx")) {
    return ".mdx"
  }

  if (entryName.endsWith(".md")) {
    return ".md"
  }

  if (entryName.endsWith(".tsx")) {
    return ".tsx"
  }

  return null
}

function toRoutePath(params: {
  baseName: string
  extension: ".md" | ".mdx" | ".tsx"
  relativePath: string
}): string {
  const { baseName, extension, relativePath } = params

  const withoutExtension = routeFileStem(relativePath, extension)
  if (isIndexRoute(baseName)) {
    const parentDir = path.dirname(relativePath)
    const normalizedParent = parentDir === "." ? "" : parentDir.replaceAll("\\", "/")
    return applyDynamicSegments(`/${normalizedParent}`)
  }

  return applyDynamicSegments(`/${withoutExtension.replaceAll("\\", "/")}`)
}

export function isIndexRoute(baseName: string): boolean {
  return baseName === "index" || baseName === "home"
}

export function applyDynamicSegments(urlPath: string): string {
  return urlPath.replaceAll(/\$(\w+)/gu, ":$1")
}
