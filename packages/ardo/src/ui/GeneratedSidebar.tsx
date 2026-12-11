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
}

export type ArdoGeneratedSidebarComponent = {
  ardoGeneratedSidebarItems?: (
    section: string,
    pathname?: string,
    record?: GeneratedSidebarRecorder
  ) => SidebarItemType[]
} & typeof ArdoGeneratedSidebar

/** The navigation Ardo generates from the route files of one top-level folder, such as `guide`. */
export function ArdoGeneratedSidebar({ section }: ArdoGeneratedSidebarProps) {
  const pathname = useArdoPath()
  const items = readGeneratedSidebar(section, pathname, use(ArdoGeneratedSidebarRecorderContext))
  if (items.length === 0) return null
  return <SidebarItems items={items} depth={0} />
}

;(ArdoGeneratedSidebar as ArdoGeneratedSidebarComponent).ardoGeneratedSidebarItems = (
  section: string,
  pathname = "",
  record?: GeneratedSidebarRecorder
) => readGeneratedSidebar(section, pathname, record)
