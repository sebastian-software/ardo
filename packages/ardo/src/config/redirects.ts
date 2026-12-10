import type { ArdoConfig } from "./types"

/** Sources are site paths; targets are site paths or absolute http(s) URLs. */
export function validateRedirectsConfig(config: ArdoConfig, errors: string[]): void {
  const redirects: unknown = config.redirects
  if (redirects === undefined) return
  if (!Array.isArray(redirects)) {
    errors.push("redirects must be an array of { from, to } entries.")
    return
  }

  for (const [index, redirect] of redirects.entries()) {
    const { from, to } = (redirect ?? {}) as { from?: unknown; to?: unknown }
    if (!isRedirectSource(from)) {
      errors.push(
        `redirects[${index}].from must be a path starting with "/", without a query or fragment.`
      )
    }
    if (!isRedirectTarget(to)) {
      errors.push(`redirects[${index}].to must be a path starting with "/" or an http(s) URL.`)
    }
  }
}

function isRedirectSource(value: unknown): boolean {
  return (
    typeof value === "string" &&
    value.startsWith("/") &&
    !value.startsWith("//") &&
    !/[\s#?]/u.test(value)
  )
}

function isRedirectTarget(value: unknown): boolean {
  if (typeof value !== "string" || /\s/u.test(value)) return false
  if (value.startsWith("/")) return !value.startsWith("//")
  try {
    const url = new URL(value)
    return url.protocol === "http:" || url.protocol === "https:"
  } catch {
    return false
  }
}
