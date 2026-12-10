import { createContext, type ReactNode, use, useMemo, useState } from "react"

import { useArdoLabels } from "../runtime/hooks"
import { ArdoLink } from "../runtime/page"
import { useArdoPath, useIsActivePath } from "../runtime/page-context"

import { joinClassNames } from "./classnames"
import * as styles from "./Nav.css"

/** Internal page path such as `/guide`. */
type RoutePath = string

// Nav context for shared state
type NavContextValue = {
  mobileMenuOpen: boolean
  setMobileMenuOpen: (open: boolean) => void
}

const NavContext = createContext<NavContextValue | null>(null)

function useNavContext() {
  return use(NavContext)
}

// =============================================================================
// Nav Component
// =============================================================================

export type ArdoNavProps = {
  children?: ReactNode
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
      className={joinClassNames("ardo-nav", className ?? styles.nav)}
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
  const navContext = useNavContext()
  const pathname = useArdoPath()
  const pathIsActive = useIsActivePath(to ?? "", false)
  const isActive = pathIsActive || matchesActiveMatch(pathname, activeMatch)
  const baseClassName = className ?? styles.navLink
  const hasHref = (href ?? "") !== ""
  const hasTo = to !== undefined

  // Handle click for mobile menu
  const handleClick = () => {
    navContext?.setMobileMenuOpen(false)
  }

  // External link
  if (hasHref) {
    return (
      <a
        href={href ?? ""}
        className={baseClassName}
        target="_blank"
        rel="noopener noreferrer"
        onClick={handleClick}
      >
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
        aria-current={isActive ? "page" : undefined}
        onClick={handleClick}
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

// =============================================================================
// NavProvider Component
// =============================================================================

export type NavProviderProps = {
  children: ReactNode
}

/**
 * Provider for Nav context (mobile menu state).
 * Used internally by Header component.
 */
export function NavProvider({ children }: NavProviderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const contextValue = useMemo(() => ({ mobileMenuOpen, setMobileMenuOpen }), [mobileMenuOpen])

  return <NavContext value={contextValue}>{children}</NavContext>
}
