import type { ReactElement } from "react"

import type { ArdoConfig } from "../config/types"

import { ArdoGeneratedSidebar } from "./GeneratedSidebar"
import { generatedSections } from "./generated-sidebar-data"
import { compareSectionIds, resolveSectionLabel } from "./section-kinds"
import { ArdoSidebarSection, type ArdoSidebarSectionProps } from "./Sidebar"
import { getLocaleFromPath } from "./version-path"

/**
 * One `ArdoSidebarSection` per top-level route folder, so `<ArdoSidebar />`
 * without children needs no hand-written section list. Known folder names get
 * their label and icon from the section catalog; the order follows
 * `sidebar.sectionOrder`, then the catalog, then the folder name.
 */
export function createGeneratedSidebarSections(
  config: Pick<ArdoConfig, "i18n" | "sidebar">,
  pathname: string
): Array<ReactElement<ArdoSidebarSectionProps>> {
  const localeIds =
    config.i18n === false || config.i18n == null
      ? []
      : config.i18n.locales.map((locale) => locale.id)
  const localeId = getLocaleFromPath(pathname, localeIds)
  const prefix = localeId == null ? "" : `${localeId}:`
  // Only the landing links are eager; each section's tree loads with its pages.
  const sections = Object.entries(generatedSections)
    .filter(([key]) => (prefix === "" ? !key.includes(":") : key.startsWith(prefix)))
    .map(([key, to]) => ({ id: key.slice(prefix.length), to }))

  const compare = compareSectionIds(config.sidebar?.sectionOrder)
  sections.sort((left, right) => compare(left.id, right.id))

  return sections.map(({ id, to }) => (
    <ArdoSidebarSection
      key={id}
      id={id}
      label={resolveSectionLabel(id)}
      to={to}
      match={sectionMatcher(localeId == null ? `/${id}` : `/${localeId}/${id}`)}
    >
      <ArdoGeneratedSidebar section={id} />
    </ArdoSidebarSection>
  ))
}

function sectionMatcher(root: string): (pathname: string) => boolean {
  return (pathname) => pathname === root || pathname.startsWith(`${root}/`)
}
