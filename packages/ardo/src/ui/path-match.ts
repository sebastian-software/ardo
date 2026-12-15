export type PathMatch = string | RegExp | ((pathname: string) => boolean)

/** String paths include descendants, but only across a slash boundary. */
export function matchesPath(pathname: string, match: PathMatch): boolean {
  if (typeof match === "function") return match(pathname)
  if (typeof match !== "string") {
    // A global or sticky expression must start fresh on every render.
    return (match.global || match.sticky ? new RegExp(match) : match).test(pathname)
  }
  if (match === "") return false
  const prefix = match.replace(/\/+$/u, "")
  return pathname === prefix || pathname.startsWith(`${prefix}/`)
}
