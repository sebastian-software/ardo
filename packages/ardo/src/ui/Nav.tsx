import type { ReactNode } from "react"

import { useArdoLabels } from "../runtime/hooks"
import { ArdoLink } from "../runtime/page"
import { useActivePathMatch, useArdoPath } from "../runtime/page-context"

import { joinClassNames } from "./classnames"
import * as styles from "./Nav.css"

/** Internal page path such as `/guide`. */
type RoutePath = string

// =============================================================================
// Nav Component
// =============================================================================

export type ArdoNavProps = {
  children?: ReactNode
  /** Additional CSS classes. */
  className?: string
  /** Accessible name of the navigation landmark. Defaults to `labels.header.navigation`. */
  label?: string
}

/**
 * Navigation container component for composing navigation links.
 *
 * @example
 * ```tsx
 * <ArdoNav>
 *   <ArdoNavLink to="/guide">Guide</ArdoNavLink>
 *   <ArdoNavLink to="/api">API</ArdoNavLink>
 *   <ArdoNavLink href="https://github.com/...">GitHub</ArdoNavLink>
 * </ArdoNav>
 * ```
 */
export function ArdoNav({ children, className, label }: ArdoNavProps) {
  const labels = useArdoLabels()
  return (
    <nav
      className={joinClassNames("ardo-nav", styles.nav, className)}
      aria-label={label ?? labels.header.navigation}
    >
      {children}
    </nav>
  )
}

// =============================================================================
// NavLink Component
// =============================================================================

export type ArdoNavLinkProps = {
  /** Internal page path such as `/guide` */
  to?: RoutePath
  /** External URL (uses anchor tag) */
  href?: string
  /** Link text or children */
  children: ReactNode
  /** Additional CSS classes */
  className?: string
  /** Active state match pattern */
  activeMatch?: string
}

/**
 * Navigation link component supporting both internal routes and external URLs.
 *
 * @example
 * ```tsx
 * // Internal link
 * <ArdoNavLink to="/guide">Guide</ArdoNavLink>
 *
 * // External link
 * <ArdoNavLink href="https://github.com/...">GitHub</ArdoNavLink>
 * ```
 */
export function ArdoNavLink({ to, href, children, className, activeMatch }: ArdoNavLinkProps) {
  const pathname = useArdoPath()
  // Same rules as the sidebar: only the page itself is "page"; a page inside the linked
  // section, or one that `activeMatch` covers, is the current section ("true").
  const pathMatch = useActivePathMatch(to ?? "", false)
  const ariaCurrent =
    pathMatch === "page"
      ? "page"
      : pathMatch === "ancestor" || matchesActiveMatch(pathname, activeMatch)
        ? "true"
        : undefined
  const isActive = ariaCurrent !== undefined
  const baseClassName = joinClassNames(styles.navLink, className)
  const hasHref = (href ?? "") !== ""
  const hasTo = to !== undefined

  // External link
  if (hasHref) {
    return (
      <a href={href ?? ""} className={baseClassName} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    )
  }

  // Internal link
  if (hasTo) {
    return (
      <ArdoLink
        to={to}
        className={[baseClassName, isActive && "active"].filter(Boolean).join(" ")}
        aria-current={ariaCurrent}
      >
        {children}
      </ArdoLink>
    )
  }

  // Text-only (no link)
  return <span className={baseClassName}>{children}</span>
}

function matchesActiveMatch(pathname: string, activeMatch: string | undefined): boolean {
  if (activeMatch == null || activeMatch === "") {
    return false
  }

  try {
    return new RegExp(activeMatch, "u").test(pathname)
  } catch {
    return pathname.startsWith(activeMatch)
  }
}
