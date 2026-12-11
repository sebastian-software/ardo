import { createContext } from "react"
import { loaders, sections, sidebars } from "virtual:ardo/generated-sidebars"

import type { SidebarItem } from "../config/types"

/** Records the key of a generated sidebar a render reads. */
export type GeneratedSidebarRecorder = (key: string) => void

/**
 * Server render only: receives every generated sidebar the page reads. The page data names them,
 * and the browser loads exactly these before it hydrates, so the sidebar, breadcrumb, and
 * prev/next links hydrate as the server rendered them.
 */
export const ArdoGeneratedSidebarRecorderContext = createContext<
  GeneratedSidebarRecorder | undefined
>(undefined)

/** Landing link of every generated section tab, keyed `section` or `locale:section`. */
export const generatedSections: Readonly<Record<string, string>> = sections

/** Trees the browser has loaded. The server's `sidebars` already holds every tree. */
const loaded = new Map<string, SidebarItem[]>()
const loading = new Map<string, Promise<void>>()

/** The items of a generated section on a page: the page's locale tree, or the unlocalized one. */
export function readGeneratedSidebar(
  section: string,
  pathname: string,
  record?: GeneratedSidebarRecorder
): SidebarItem[] {
  const locale = pathname.split("/")[1]
  const key = [`${locale}:${section}`, section].find(
    (candidate) => Object.hasOwn(sidebars, candidate) || Object.hasOwn(loaders, candidate)
  )
  if (key == null) return []
  record?.(key)
  return (Object.hasOwn(sidebars, key) ? sidebars[key] : loaded.get(key)) ?? []
}

/** Load the generated sidebars the server rendered on this page; the browser calls it once. */
export async function loadGeneratedSidebars(keys: readonly string[]): Promise<void> {
  await Promise.all(
    keys.map(async (key) => {
      if (!Object.hasOwn(loaders, key)) return
      let load = loading.get(key)
      if (load == null) {
        load = loaders[key]().then((sidebarModule) => {
          loaded.set(key, sidebarModule.default)
        })
        loading.set(key, load)
      }
      await load
    })
  )
}
