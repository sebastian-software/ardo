import type { Dirent } from "node:fs"

import fs from "node:fs/promises"
import path from "node:path"

import type { MarkdownConfig, SidebarConfig, SidebarItem } from "../config/types"
import {
  createManifestRouteIdentity,
  isDynamicRouteFile,
  type RouteManifestOptions,
} from "./route-manifest"

import { formatTitleFromName } from "../shared/title-case"
import { routeFileStem, stripTrailingExtension } from "./path-utils"
import { type DirectoryTrail, enterDirectory, startDirectoryTrail } from "./route-directories"
import type { RouteIdentity } from "./route-identity"
import { isIgnoredRouteFile, isIndexRoute } from "./routes-core"
import {
  isFileNotFoundError,
  readSidebarIndexFrontmatter,
  readSidebarPageFrontmatter,
  type SidebarFrontmatter,
} from "./sidebar-frontmatter"
import { sortNodesBySectionOrder } from "./sidebar-order"

type SidebarNode = {
  text: string
  apiCategory?: string
  badge?: string
  link?: string
  items?: SidebarNode[]
  collapsed?: boolean
  order?: number
  sectionId: string
} & Partial<RouteIdentity>

type SidebarGenerationOptions = RouteManifestOptions & SidebarConfig

type SidebarScanContext = {
  localePrefix?: string
  options: RouteManifestOptions
  rootDir: string
  trail: DirectoryTrail
}

export async function generateSidebar(
  routesDir: string,
  options: SidebarGenerationOptions = {}
): Promise<SidebarItem[]> {
  const nodes = await scanSidebarDirectory(routesDir, {
    options,
    rootDir: routesDir,
    trail: startDirectoryTrail(routesDir),
  })
  sortNodesBySectionOrder(nodes, options.sectionOrder)
  return nodes.map((node) => stripOrderFromNode(node))
}

/**
 * Build one sidebar tree per top-level routes folder.
 *
 * The flat `generateSidebar` returns a single nested array — fine for sites
 * where everything lives in one column. For context-driven sites (Guide vs.
 * API vs. …) each top-level folder gets its own subtree, keyed by folder
 * name (`guide`, `api-reference`, …). Top-level files like `home.tsx` are
 * skipped — they belong to a bare layout, not a sidebar context.
 */
export async function generateContextSidebars(
  routesDir: string,
  options: RouteManifestOptions = {}
): Promise<Record<string, SidebarItem[]>> {
  if (options.localeIds != null && options.localeIds.length > 0) {
    return generateLocalizedContextSidebars(routesDir, options)
  }
  return generateNonLocalizedContextSidebars(routesDir, options)
}

async function generateNonLocalizedContextSidebars(
  routesDir: string,
  options: RouteManifestOptions
): Promise<Record<string, SidebarItem[]>> {
  const sidebars: Record<string, SidebarItem[]> = {}
  const rootTrail = startDirectoryTrail(routesDir)
  const entries = await readDirectoryEntries(routesDir)
  for (const entry of entries) {
    const fullPath = path.join(routesDir, entry.name)
    const trail = enterDirectory(entry, fullPath, rootTrail)
    if (trail == null) continue
    const nodes = await scanSidebarDirectory(fullPath, { options, rootDir: routesDir, trail })
    if (nodes.length > 0) sidebars[entry.name] = nodes.map((node) => stripOrderFromNode(node))
  }
  return sidebars
}

async function generateLocalizedContextSidebars(
  routesDir: string,
  options: RouteManifestOptions
): Promise<Record<string, SidebarItem[]>> {
  const sidebars: Record<string, SidebarItem[]> = {}
  for (const localeId of options.localeIds ?? []) {
    const localeDir = path.join(routesDir, localeId)
    const localeTrail = startDirectoryTrail(localeDir)
    const entries = await readDirectoryEntries(localeDir)
    for (const entry of entries) {
      const fullPath = path.join(localeDir, entry.name)
      const trail = enterDirectory(entry, fullPath, localeTrail)
      if (trail == null) continue
      const nodes = await scanSidebarDirectory(fullPath, {
        localePrefix: localeId,
        options: { ...options, localeId, localeIds: undefined },
        rootDir: localeDir,
        trail,
      })
      if (nodes.length > 0) {
        sidebars[`${localeId}:${entry.name}`] = nodes.map((node) => stripOrderFromNode(node))
      }
    }
  }
  return sidebars
}

/** A missing directory, including one removed while the dev server scans, has no entries. */
export async function readDirectoryEntries(directory: string): Promise<Dirent[]> {
  try {
    const entries = await fs.readdir(directory, { withFileTypes: true })
    return entries.filter((entry) => !isDynamicRouteFile(entry.name))
  } catch (error) {
    if (isFileNotFoundError(error)) return []
    throw error
  }
}

async function scanSidebarDirectory(
  dir: string,
  context: SidebarScanContext
): Promise<SidebarNode[]> {
  const entries = await readDirectoryEntries(dir)
  const nodes: SidebarNode[] = []

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name)

    const trail = enterDirectory(entry, fullPath, context.trail)
    if (trail != null) {
      const directoryNode = await createDirectoryNode(entry, fullPath, { ...context, trail })
      if (directoryNode != null) {
        nodes.push(directoryNode)
      }
      continue
    }

    const fileNode = await createMarkdownNode(entry, fullPath, context)
    if (fileNode != null) {
      nodes.push(fileNode)
    }
  }

  sortNodes(nodes)
  return nodes
}

async function createDirectoryNode(
  entry: Dirent,
  fullPath: string,
  context: SidebarScanContext
): Promise<null | SidebarNode> {
  const relativePath = path.relative(context.rootDir, fullPath)
  const metadata = await readDirectoryIndexMetadata(fullPath, context.options.markdown)

  if (metadata?.sidebar === false) {
    return null
  }

  const identity =
    metadata == null ? undefined : createSidebarRouteIdentity(relativePath, context.options)
  const link = identity?.routePath

  if (metadata?.sidebar === "leaf") {
    // Show the folder as a single link without auto-listing its children.
    // Requires an index page to provide a valid link.
    if (identity == null) return null
    return {
      ...sidebarNodeDisplay(metadata, entry.name),
      ...toSidebarRouteFields(identity, context.localePrefix),
      order: metadata.order,
      sectionId: entry.name,
    }
  }

  const children = await scanSidebarDirectory(fullPath, context)
  if (children.length === 0) {
    return null
  }

  return {
    ...sidebarNodeDisplay(metadata, entry.name, commonApiCategory(children)),
    link,
    ...(identity == null ? {} : toSidebarRouteFields(identity, context.localePrefix)),
    items: children,
    collapsed: metadata?.collapsed,
    order: metadata?.order,
    sectionId: entry.name,
  }
}

async function createMarkdownNode(
  entry: Dirent,
  fullPath: string,
  context: SidebarScanContext
): Promise<null | SidebarNode> {
  if (!isSidebarMarkdownFile(entry.name)) {
    return null
  }

  const extension = entry.name.endsWith(".mdx") ? ".mdx" : ".md"
  const frontmatter = await readSidebarPageFrontmatter(fullPath, context.options.markdown)
  if (frontmatter == null || frontmatter.sidebar === false) {
    return null
  }

  const name = stripTrailingExtension(entry.name, extension)
  const relativePath = path.relative(context.rootDir, fullPath)
  const routePath = `/${routeFileStem(relativePath, extension)}`
  const identity = createSidebarRouteIdentity(routePath, context.options)

  return {
    ...sidebarNodeDisplay(frontmatter, name),
    ...toSidebarRouteFields(identity, context.localePrefix),
    order: frontmatter.order,
    sectionId: name,
  }
}

function sidebarNodeDisplay(
  metadata: null | SidebarFrontmatter,
  fallback: string,
  apiCategory?: string
): Pick<SidebarNode, "text" | "badge" | "apiCategory"> {
  const options = typeof metadata?.sidebar === "object" ? metadata.sidebar : undefined
  return {
    text: options?.label ?? metadata?.title ?? apiCategory ?? formatTitleFromName(fallback),
    apiCategory: metadata?._ardoApi?.category,
    ...(options?.badge == null ? {} : { badge: options.badge }),
  }
}

function commonApiCategory(children: SidebarNode[]): string | undefined {
  const category = children[0]?.apiCategory
  return category != null && children.every((node) => node.apiCategory === category)
    ? category
    : undefined
}

export function createSidebarRouteIdentity(
  routePath: string,
  options: RouteManifestOptions
): RouteIdentity {
  return createManifestRouteIdentity(routePath, options.localeId, options)
}

export function toSidebarRouteFields(
  identity: RouteIdentity,
  localePrefix?: string
): Partial<RouteIdentity> & Pick<SidebarNode, "link"> {
  return {
    link: localePrefix == null ? identity.routePath : `/${localePrefix}${identity.routePath}`,
    routePath: identity.routePath,
    publicPath: identity.publicPath,
    ...(identity.versionId == null ? {} : { versionId: identity.versionId }),
    ...(identity.localeId == null ? {} : { localeId: identity.localeId }),
  }
}

export async function readDirectoryIndexMetadata(
  fullPath: string,
  markdown?: MarkdownConfig
): Promise<null | SidebarFrontmatter> {
  for (const indexFileName of ["index.mdx", "index.md", "home.mdx", "home.md"]) {
    const metadata = await readSidebarIndexFrontmatter(path.join(fullPath, indexFileName), markdown)
    if (metadata != null) {
      return metadata
    }
  }

  return null
}

function sortNodes(nodes: SidebarNode[]): void {
  nodes.sort((leftNode, rightNode) => {
    if (leftNode.order != null && rightNode.order != null) {
      return leftNode.order - rightNode.order
    }

    if (leftNode.order != null) {
      return -1
    }

    if (rightNode.order != null) {
      return 1
    }

    // A fixed locale keeps the order independent of the build machine.
    return leftNode.text.localeCompare(rightNode.text, "en")
  })
}

function isSidebarMarkdownFile(fileName: string): boolean {
  const extension = fileName.endsWith(".mdx") ? ".mdx" : fileName.endsWith(".md") ? ".md" : null
  if (extension == null || isIgnoredRouteFile(fileName)) return false
  // Index pages link the folder node instead of appearing as its children.
  return !isIndexRoute(stripTrailingExtension(fileName, extension))
}

function stripOrderFromNode(node: SidebarNode): SidebarItem {
  return {
    text: node.text,
    ...(node.badge == null ? {} : { badge: node.badge }),
    ...(node.link == null ? {} : { to: node.link }),
    ...(node.routePath == null ? {} : { routePath: node.routePath }),
    ...(node.publicPath == null ? {} : { publicPath: node.publicPath }),
    ...(node.versionId == null ? {} : { versionId: node.versionId }),
    ...(node.localeId == null ? {} : { localeId: node.localeId }),
    ...(node.collapsed == null ? {} : { collapsed: node.collapsed }),
    ...(node.items == null ? {} : { items: node.items.map((item) => stripOrderFromNode(item)) }),
  }
}
