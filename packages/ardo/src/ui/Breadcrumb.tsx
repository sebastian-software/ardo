import type { SidebarItem } from "../config/types"

import { useArdoContext, useArdoLabels } from "../runtime/hooks"
import { ArdoLink } from "../runtime/page"
import { useArdoPath } from "../runtime/page-context"
import { sidebarPathsMatch } from "../runtime/sidebar-utils"
import * as styles from "./Breadcrumb.css"
import { ChromeIcon } from "./chrome-icons"

function findBreadcrumb(items: SidebarItem[], path: string): SidebarItem[] | undefined {
  for (const item of items) {
    if (sidebarPathsMatch(item.link, path)) return [item]
    const children = item.items == null ? undefined : findBreadcrumb(item.items, path)
    if (children != null) return [item, ...children]
  }
}

export function ArdoBreadcrumb() {
  const { sidebar, sidebarSection } = useArdoContext()
  const labels = useArdoLabels()
  const pathname = useArdoPath()
  const items = findBreadcrumb(sidebar, pathname)
  if (items == null || !items.at(-1)?.text) return null

  const showSection =
    !!sidebarSection?.text &&
    !items.some(
      ({ link }) => sidebarSection.link != null && sidebarPathsMatch(link, sidebarSection.link)
    )
  const trail = []
  let trailKey = ""
  for (const { text, link } of showSection ? [sidebarSection, ...items] : items) {
    if (text === "") continue
    trailKey += `/${link ?? text}`
    trail.push({ key: trailKey, text, link })
  }
  return (
    <nav className={`ardo-breadcrumb ${styles.breadcrumb}`} aria-label={labels.breadcrumb.label}>
      <ol className={`ardo-breadcrumb-list ${styles.breadcrumbList}`}>
        {trail.map(({ key, text, link }, index) => (
          <li key={key} className={`ardo-breadcrumb-item ${styles.breadcrumbItem}`}>
            {index > 0 && (
              <span className={styles.breadcrumbSeparator} aria-hidden="true">
                <ChromeIcon name="chevron" size={12} />
              </span>
            )}
            {index === trail.length - 1 ? (
              <span
                className={`ardo-breadcrumb-current ${styles.breadcrumbCurrent}`}
                aria-current="page"
              >
                {text}
              </span>
            ) : link ? (
              <ArdoLink to={link} className={`ardo-breadcrumb-link ${styles.breadcrumbLink}`}>
                {text}
              </ArdoLink>
            ) : (
              <span>{text}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  )
}
