/** Choose one destination. Internal paths use the configured base. */
export type LinkTarget = { to: string; href?: never } | { href: string; to?: never }
export type OptionalLinkTarget = { to?: string; href?: never } | { href: string; to?: never }

export type HeroAction = LinkTarget & {
  text: string
  theme?: "alt" | "brand"
}

export function hasLinkTarget<T extends object>(value: T): value is T & LinkTarget {
  if ("link" in value) return false
  return (
    ("to" in value && typeof value.to === "string" && !("href" in value)) ||
    ("href" in value && typeof value.href === "string" && !("to" in value))
  )
}
