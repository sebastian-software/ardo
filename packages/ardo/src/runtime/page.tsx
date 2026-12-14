import { type AnchorHTMLAttributes, type ReactNode, use, useMemo } from "react"

import {
  type ArdoPage,
  ArdoPageContext,
  normalizeBase,
  normalizePath,
  useActivePathMatch,
  useArdoHref,
} from "./page-context"
import { readRouteHandle } from "./route-handle"

export type ArdoPageProviderProps = Partial<Omit<ArdoPage, "handle">> & {
  children: ReactNode
  /** JavaScript and existing providers can supply untyped route data. */
  handle?: unknown
}

/**
 * Describe the page being rendered. Ardo's renderer provides it for every page;
 * tests and isolated previews use it to render components at a given path.
 */
export function ArdoPageProvider({
  children,
  base = "/",
  path = "/",
  component,
  error,
  frontmatter,
  handle,
  source,
}: ArdoPageProviderProps) {
  const value = useMemo(
    () => ({
      base: normalizeBase(base),
      component,
      error,
      frontmatter,
      handle: readRouteHandle(handle),
      path: normalizePath(path),
      source,
    }),
    [base, component, error, frontmatter, handle, path, source]
  )
  return <ArdoPageContext value={value}>{children}</ArdoPageContext>
}

/** Render the current page's content, or its error component. */
export function ArdoOutlet() {
  const { component: Component } = use(ArdoPageContext)
  return Component == null ? null : <Component />
}

export type ArdoLinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  /** Internal path such as `/guide/intro`, a relative path, an anchor, or an external URL. */
  to: string
  children?: ReactNode
}

/** Link to another page. Internal targets get the site's base path. */
export function ArdoLink({ to, children, ...props }: ArdoLinkProps) {
  const href = useArdoHref(to)
  return (
    <a {...props} href={href}>
      {children}
    </a>
  )
}

export type ArdoActiveLinkProps = Omit<ArdoLinkProps, "className"> & {
  /** Only match the exact path, not its descendants. */
  end?: boolean
  /** A string gets `active` appended when the link matches the current page. */
  className?: ((state: { isActive: boolean }) => string | undefined) | string
}

const ariaCurrentByMatch = { ancestor: "true", page: "page" } as const

/**
 * Link that knows whether it points at the current page. On the page itself it sets
 * `aria-current="page"`; on a page inside the linked folder (without `end`) it sets
 * `aria-current="true"`. Both states count as active: a string class name gets `active`.
 */
export function ArdoActiveLink({
  to,
  end = false,
  className,
  children,
  ...props
}: ArdoActiveLinkProps) {
  const match = useActivePathMatch(to, end)
  const isActive = match !== undefined
  const resolvedClassName =
    typeof className === "function"
      ? className({ isActive })
      : [className, isActive && "active"].filter(Boolean).join(" ") || undefined
  return (
    <ArdoLink
      {...props}
      to={to}
      className={resolvedClassName}
      aria-current={match === undefined ? undefined : ariaCurrentByMatch[match]}
    >
      {children}
    </ArdoLink>
  )
}
