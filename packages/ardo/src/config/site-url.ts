// Resolves paths when no `siteUrl` is configured; only the path part is returned then.
const LOCAL_ORIGIN = "https://ardo.invalid"

/**
 * The absolute URL of a root-relative public path, such as `/docs/guide/my page`, on the site.
 * Every generated absolute URL (sitemap, robots, canonical, `og:url`, JSON-LD, llms.txt, feeds)
 * goes through here, so all of them join and percent-encode the path the same way: spaces and
 * non-ASCII characters are encoded, existing `%XX` escapes stay as they are. `siteUrl` is an
 * origin (config validation rejects a path, query, or hash), and the path already carries the
 * deployment base. Without `siteUrl`, the encoded path itself.
 */
export function absoluteSiteUrl(publicPath: string, siteUrl: string): string {
  const url = new URL(publicPath, siteUrl === "" ? LOCAL_ORIGIN : siteUrl)
  return siteUrl === "" ? `${url.pathname}${url.search}${url.hash}` : url.href
}

/** Whether an absolute http(s) URL names only an origin: no path below `/`, no query, no hash. */
export function isSiteOrigin(value: string): boolean {
  const url = new URL(value)
  return url.pathname === "/" && url.search === "" && url.hash === "" && !/[?#]/u.test(value)
}

/** Config validation messages for `siteUrl`: none when it is unset, empty, or an origin. */
export function siteUrlErrors(siteUrl: string | undefined): string[] {
  if (siteUrl === undefined || siteUrl === "") return []
  if (!isHttpUrl(siteUrl)) return ["siteUrl must be an absolute URL."]
  if (isSiteOrigin(siteUrl)) return []
  return [
    `siteUrl must be an origin such as "https://example.com", without a path, query, or hash (got "${siteUrl}"); put a subpath in base.`,
  ]
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return url.protocol === "http:" || url.protocol === "https:"
  } catch {
    return false
  }
}
