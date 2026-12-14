import { use } from "react"

import { useArdoPath } from "../runtime/page-context"

import type { SidebarItem as SidebarItemType } from "../config/types"

import {
  ArdoGeneratedSidebarRecorderContext,
  type GeneratedSidebarRecorder,
  readGeneratedSidebar,
} from "./generated-sidebar-data"
import { SidebarItems } from "./Sidebar"

export type ArdoGeneratedSidebarProps = {
  /** Top-level generated navigation section, such as "guide" or "api-reference". */
  section: string
  /** Return the items to render, in navigation order. */
  transform?: (items: readonly SidebarItemType[]) => readonly SidebarItemType[]
}

export type ArdoGeneratedSidebarComponent = {
  ardoGeneratedSidebarItems?: (
    props: ArdoGeneratedSidebarProps,
    pathname?: string,
    record?: GeneratedSidebarRecorder
  ) => SidebarItemType[]
} & typeof ArdoGeneratedSidebar

/** The navigation Ardo generates from the route files of one top-level folder, such as `guide`. */
export function ArdoGeneratedSidebar(props: ArdoGeneratedSidebarProps) {
  const pathname = useArdoPath()
  const items = resolveGeneratedSidebar(props, pathname, use(ArdoGeneratedSidebarRecorderContext))
  if (items.length === 0) return null
  return <SidebarItems items={items} depth={0} />
}

function resolveGeneratedSidebar(
  { section, transform }: ArdoGeneratedSidebarProps,
  pathname = "",
  record?: GeneratedSidebarRecorder
): SidebarItemType[] {
  const items = readGeneratedSidebar(section, pathname, record)
  return transform == null ? items : [...transform(items.map((item) => cloneItem(item)))]
}

/** A transform runs in both rendering and page navigation, against a fresh tree each time. */
function cloneItem(item: SidebarItemType): SidebarItemType {
  return item.items == null
    ? { ...item }
    : { ...item, items: item.items.map((child) => cloneItem(child)) }
}

;(ArdoGeneratedSidebar as ArdoGeneratedSidebarComponent).ardoGeneratedSidebarItems =
  resolveGeneratedSidebar
