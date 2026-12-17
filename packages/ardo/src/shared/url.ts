// Browser-safe URL and path helpers shared by build and runtime code. This module imports
// nothing, so config, build, and UI modules can all use it without import cycles.

/** The value without leading or trailing slashes: `/docs/guide/` becomes `docs/guide`. */
export function trimSlashes(value: string): string {
  return value.replaceAll(/^\/+|\/+$/gu, "")
}

/**
 * The path with every run of slashes or backslashes collapsed to one slash, so a page path such
 * as `//host/page` can never turn into a protocol-relative URL: browsers treat a leading `//`
 * or `/\` as the start of another host.
 */
export function collapseSlashes(path: string): string {
  return path.replaceAll(/[/\\]{2,}/gu, "/")
}

/** A base path with one leading and one trailing slash, such as `/docs/`; `/` when empty. */
export function normalizeBasePath(value: string): string {
  const trimmed = trimSlashes(value.trim())
  return trimmed === "" ? "/" : `/${trimmed}/`
}

/**
 * Join two directory paths into one base path with a trailing slash, such as `/docs/v6/` for
 * `docs` and `/v6`. For the public address of a page or file, use `buildPublicPath` or
 * `toAbsoluteUrl` from `route-identity`, which keep a page path without a trailing slash.
 */
export function joinUrlPath(basePath: string, routePath: string): string {
  const base = trimSlashes(normalizeBasePath(basePath))
  const route = trimSlashes(normalizeBasePath(routePath))
  const joined = [base, route].filter(Boolean).join("/")
  return joined === "" ? "/" : `/${joined}/`
}

/** Whether a file name or path names a Markdown page: it ends in `.md` or `.mdx`. */
export function isMarkdownFile(filePath: string): boolean {
  return filePath.endsWith(".md") || filePath.endsWith(".mdx")
}

/**
 * Whether a link leaves the site: an `http:` or `https:` URL, in any letter case, or a
 * protocol-relative `//host/path` URL. Ardo opens such links in a new tab.
 */
export function isExternalUrl(href: string): boolean {
  return /^(?:https?:)?\/\//iu.test(href)
}

/**
 * Whether a link target is a URL rather than a path on the site: it has a scheme, such as
 * `https:` or `mailto:`, or it starts with `//`.
 */
export function isAbsoluteUrl(href: string): boolean {
  return /^[a-z][\d+.a-z-]*:/iu.test(href) || href.startsWith("//")
}
