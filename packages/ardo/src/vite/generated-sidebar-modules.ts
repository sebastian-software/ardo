import type { SidebarItem } from "../config/types"
import type { RouteManifestOptions } from "./route-manifest"

import { generateContextSidebars } from "./sidebar-index"
import { generateContextSectionIndexes } from "./sidebar-section-indexes"

export const VIRTUAL_GENERATED_SIDEBARS_ID = "virtual:ardo/generated-sidebars"

const SECTION_QUERY = "?section="

/** The generated sidebars of a site, keyed `section` or `locale:section`. */
export type GeneratedSidebarData = {
  /** Landing link of every section tab: its index page, or else its first link. */
  sections: Record<string, string>
  sidebars: Record<string, SidebarItem[]>
}

/** Module id of one section's sidebar, which the browser loads with the pages of that section. */
export function generatedSidebarSectionId(key: string): string {
  return `${VIRTUAL_GENERATED_SIDEBARS_ID}${SECTION_QUERY}${encodeURIComponent(key)}`
}

/**
 * The section key of a sidebar module id, resolved (`\0`) or not, or of a Vite manifest key that
 * ends in one; `undefined` for any other id.
 */
export function readGeneratedSidebarSectionKey(id: string): string | undefined {
  const marker = `${VIRTUAL_GENERATED_SIDEBARS_ID}${SECTION_QUERY}`
  const start = id.lastIndexOf(marker)
  if (start === -1) return undefined
  try {
    return decodeURIComponent(id.slice(start + marker.length))
  } catch {
    return undefined
  }
}

export async function generateSidebarData(
  routesDir: string,
  options: RouteManifestOptions
): Promise<GeneratedSidebarData> {
  const [generated, indexes] = await Promise.all([
    generateContextSidebars(routesDir, options),
    generateContextSectionIndexes(routesDir, options),
  ])
  const sections: Record<string, string> = {}
  const sidebars: Record<string, SidebarItem[]> = {}
  for (const [key, items] of Object.entries(generated)) {
    sidebars[key] = items.map((item) => toClientSidebarItem(item))
    const landing = indexes[key] ?? firstLink(items)
    if (landing != null) sections[key] = landing
  }
  return { sections, sidebars }
}

/**
 * `virtual:ardo/generated-sidebars`. Only the section landing links are eager. The server render
 * reads every tree synchronously; the browser loads the trees a page rendered before it hydrates.
 */
export function generatedSidebarsModule(
  data: GeneratedSidebarData,
  consumer: "client" | "server" | undefined
): string {
  const sections = `export const sections = ${JSON.stringify(data.sections)};`
  if (consumer === "client") {
    const loaders = Object.keys(data.sidebars)
      .map(
        (key) =>
          `${JSON.stringify(key)}: () => import(${JSON.stringify(generatedSidebarSectionId(key))})`
      )
      .join(",")
    return `${sections} export const sidebars = {}; export const loaders = {${loaders}};`
  }
  return `${sections} export const sidebars = ${JSON.stringify(data.sidebars)}; export const loaders = {};`
}

/** One section's sidebar tree. */
export function generatedSidebarSectionModule(data: GeneratedSidebarData, key: string): string {
  return `export default ${JSON.stringify(Object.hasOwn(data.sidebars, key) ? data.sidebars[key] : [])}`
}

/** The fields the sidebar renders. Route identity fields stay with the build-time manifest. */
function toClientSidebarItem(item: SidebarItem): SidebarItem {
  return {
    text: item.text,
    ...(item.badge == null ? {} : { badge: item.badge }),
    ...(item.href != null ? { href: item.href } : item.to != null ? { to: item.to } : {}),
    ...(item.collapsed == null ? {} : { collapsed: item.collapsed }),
    ...(item.items == null ? {} : { items: item.items.map((child) => toClientSidebarItem(child)) }),
  }
}

function firstLink(items: SidebarItem[] | undefined): string | undefined {
  for (const item of items ?? []) {
    if (item.to != null && item.to !== "") return item.to
    const nested = firstLink(item.items)
    if (nested != null) return nested
  }
  return undefined
}
