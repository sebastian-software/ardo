import type { LinkTarget } from "../config/types"

export function hasLinkTarget<T extends object>(value: T): value is T & LinkTarget {
  if ("link" in value) return false
  return (
    ("to" in value && typeof value.to === "string" && !("href" in value)) ||
    ("href" in value && typeof value.href === "string" && !("to" in value))
  )
}
