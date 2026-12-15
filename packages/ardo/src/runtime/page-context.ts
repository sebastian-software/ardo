import { type ComponentType, createContext, use } from "react"

import type { ArdoRouteHandle } from "./route-handle"

import {
  ArdoRouteHrefsContext,
  ArdoRoutePathsContext,
  ArdoTrailingSlashContext,
} from "./route-paths"
import { isAbsoluteUrl } from "../shared/url"
import { spellPagePath } from "./trailing-slash"

/**
 * One `<meta>`, `<title>`, `<link>`, or JSON-LD `<script>` description, as returned by a `meta`
 * export. `"script:ld+json"` is serialized into a `<script type="application/ld+json">`.
 *
 * Undefined `tagName` attributes are omitted. Allowing them lets TypeScript accept an inferred
 * list that mixes `{ title }` with `link` descriptors, which it widens with `title?: undefined`.
 */
export type ArdoMetaDescriptor =
  | { charSet: string }
  | { title: string }
  | { name: string; content: string }
  | { property: string; content: string }
  | { httpEquiv: string; content: string }
  | { tagName: "link"; [attribute: string]: string | undefined }
  | { tagName: "meta"; [attribute: string]: string | undefined }
  | { "script:ld+json": Record<string, unknown> }

/** Signature of the optional `meta` export of a route module or `app/root.tsx`. */
export type ArdoMetaFunction = () => ArdoMetaDescriptor[]

/** An error the page renders instead of its content, such as a missing route. */
export type ArdoPageError = { status: number; message?: string } | Error

/** Whether the page error is a missing page rather than a render error. */
export function isArdoNotFound(error: ArdoPageError | undefined): boolean {
  return error != null && !(error instanceof Error) && error.status === 404
}

/** What Ardo knows about the page it renders. */
export type ArdoPage = {
  /** Public base path of the site, with leading and trailing slash. */
  base: string
  /** Page component, or the error component when `error` is set. */
  component?: ComponentType
  /** Error that replaced the page content. */
  error?: ArdoPageError
  /** The route module's `handle` export. */
  handle?: ArdoRouteHandle & Readonly<Record<string, unknown>>
  /**
   * The route module's `frontmatter` export: a Markdown page's frontmatter, including fields Ardo
   * does not read, such as a site's own `counterpart`. On a generated publication index or tag
   * archive, it is what the site module's `frontmatter` export returns for that page. It comes
   * from the page's own route chunk, so the root can read it on the server and during hydration.
   */
  frontmatter?: Readonly<Record<string, unknown>>
  /** Path of the page without the base path, starting with a slash. */
  path: string
  /** Source identity and optional modification time from the route table, sent to the client. */
  source?: { relativePath: string; sourcePath?: string; lastUpdated?: number }
}

export const ArdoPageContext = createContext<ArdoPage>({ base: "/", path: "/" })

/** Path, base path, route `handle`, error, and source of the page Ardo renders. */
export function useArdoPage(): ArdoPage {
  return use(ArdoPageContext)
}

/** Path of the current page without the base path, for example `/guide/intro`. */
export function useArdoPath(): string {
  return use(ArdoPageContext).path
}

/** Resolve an internal link target against the current page and the base path. */
export function useArdoHref(to: string): string {
  return useArdoHrefResolver()(to)
}

/** Bind link resolution to the current page and the generated route paths. */
export function useArdoHrefResolver(): (to: string) => string {
  const page = use(ArdoPageContext)
  const routePaths = use(ArdoRoutePathsContext)
  const hrefs = use(ArdoRouteHrefsContext)
  const trailingSlash = use(ArdoTrailingSlashContext)
  return (to) => resolveArdoHref(to, { ...page, routeHrefs: hrefs, trailingSlash }, routePaths)
}

/** Whether `to` names the current page, or with `end: false` one of its ancestors. */
export function useArdoActivePath(to: string, end = false): boolean {
  return useActivePathMatch(to, end) !== undefined
}

/**
 * How `to` relates to the current page: `"page"` for the page itself, `"ancestor"` for a
 * folder that contains it (only with `end: false`), or `undefined`.
 */
export function useActivePathMatch(to: string, end = false): "ancestor" | "page" | undefined {
  const { base, path } = use(ArdoPageContext)
  const internal = toInternalPath(to, { base, path })
  if (internal == null) return undefined
  const target = trimTrailingSlash(internal)
  const current = trimTrailingSlash(path)
  if (current === target) return "page"
  if (end || target === "/") return undefined
  return current.startsWith(`${target}/`) ? "ancestor" : undefined
}

/** Load another page. Pages are static documents, so this is a full navigation. */
export function navigateTo(href: string): void {
  globalThis.location.assign(href)
}

/**
 * Resolve a link target to the URL an `<a>` needs. Pages live in folders, so
 * page links end with a slash and reach the page without a host redirect, unless the site sets
 * `trailingSlash: false`.
 */
export function resolveArdoHref(
  to: string,
  page: {
    base: string
    path: string
    routeHrefs?: ReadonlyMap<string, string>
    /** The site's `trailingSlash` setting. */
    trailingSlash?: boolean
  },
  routePaths?: ReadonlySet<string>
): string {
  if (to === "" || isAbsoluteUrl(to) || to.startsWith("#") || to.startsWith("?")) return to
  const target = toInternalPath(to, page)
  if (target == null) return to
  const mapped = resolveMappedHref(to, target, page)
  if (mapped != null) return mapped
  const base = normalizeBase(page.base)
  const pathname =
    target === "/" ? base : `${base.slice(0, -1)}${withPageSlash(target, routePaths)}`
  const spelled =
    page.trailingSlash === false && pathname !== base && pathname.endsWith("/")
      ? spellPagePath(pathname, false, base)
      : pathname
  return spelled + to.slice(firstIndexOf(to, ["?", "#"]))
}

function resolveMappedHref(
  to: string,
  target: string,
  page: { base: string; routeHrefs?: ReadonlyMap<string, string>; trailingSlash?: boolean }
): string | undefined {
  const routeHrefs = page.routeHrefs
  if (routeHrefs != null && routeHrefs.size > 0) {
    const key = target.length > 1 ? target.replace(/\/+$/u, "") : target
    let publicPath = routeHrefs.get(key)
    if (publicPath == null) {
      try {
        publicPath = routeHrefs.get(decodeURIComponent(key))
      } catch {
        /* Keep malformed URLs unchanged. */
      }
    }
    if (publicPath == null)
      publicPath = [...routeHrefs.values()].find((href) => href.replace(/\/+$/u, "") === key)
    if (publicPath != null)
      return (
        spellPagePath(publicPath, page.trailingSlash ?? true, normalizeBase(page.base)) +
        to.slice(firstIndexOf(to, ["?", "#"]))
      )
    if (page.base !== "/" && (target.startsWith(page.base) || target === page.base.slice(0, -1)))
      return to
  }
}

export function normalizeBase(base: string): string {
  const trimmed = base.replaceAll(/^\/+|\/+$/gu, "")
  return trimmed === "" ? "/" : `/${trimmed}/`
}

export function normalizePath(pathname: string): string {
  return pathname.startsWith("/") ? pathname : `/${pathname}`
}

/** Add the folder slash to page paths; paths to files such as `llms.txt` stay as they are. */
function withPageSlash(pathname: string, routePaths?: ReadonlySet<string>): string {
  if (pathname.endsWith("/")) return pathname
  if (isKnownRoute(pathname, routePaths)) return `${pathname}/`
  const lastSegment = pathname.slice(pathname.lastIndexOf("/") + 1)
  return lastSegment.includes(".") ? pathname : `${pathname}/`
}

/** Route files use decoded names; authored URLs may percent-encode Unicode. */
function isKnownRoute(pathname: string, routePaths?: ReadonlySet<string>): boolean {
  if (routePaths?.has(pathname)) return true
  try {
    return routePaths?.has(decodeURIComponent(pathname)) ?? false
  } catch {
    return false
  }
}

/**
 * Internal path of a link target without the base path, query, or hash, or
 * `undefined` for external URLs. A trailing slash in the target is kept.
 */
function toInternalPath(to: string, page: { base: string; path: string }): string | undefined {
  if (isAbsoluteUrl(to)) return undefined
  const pathPart = to.slice(0, firstIndexOf(to, ["?", "#"]))
  if (pathPart === "") return page.path
  if (pathPart.startsWith("/")) return normalizeDots(pathPart)
  const directory = page.path.endsWith("/") ? page.path : page.path.replace(/[^/]*$/u, "")
  return normalizeDots(`${directory}${pathPart}`)
}

function firstIndexOf(value: string, characters: string[]): number {
  const indices = characters.map((character) => value.indexOf(character)).filter((i) => i !== -1)
  return indices.length === 0 ? value.length : Math.min(...indices)
}

function normalizeDots(pathname: string): string {
  const segments: string[] = []
  for (const segment of pathname.split("/")) {
    if (segment === "..") segments.pop()
    else if (segment !== "." && segment !== "") segments.push(segment)
  }
  const trailing = pathname.endsWith("/") && segments.length > 0 ? "/" : ""
  return `/${segments.join("/")}${trailing}`
}

function trimTrailingSlash(pathname: string): string {
  return pathname.length > 1 ? pathname.replace(/\/+$/u, "") : pathname
}
