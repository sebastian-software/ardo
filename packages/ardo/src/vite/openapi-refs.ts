/** A Reference Object. OpenAPI 3.1 lets `summary` and `description` override the target's. */
export type Reference = { $ref: string; description?: string; summary?: string }

export type RefResolver = {
  /** Returns the referenced object, or `undefined` after a warning if it can't be resolved. */
  resolve: <T extends object>(value: Reference | T, where: string) => T | undefined
}

type Overrides = { description?: string; summary?: string }

/**
 * Resolves local references such as `#/components/parameters/Limit`. External,
 * missing, and circular references resolve to `undefined` with one warning
 * each, so the page omits the entry instead of rendering a blank one.
 */
export function createRefResolver(document: object): RefResolver {
  const warned = new Set<string>()
  return {
    resolve<T extends object>(value: Reference | T, where: string): T | undefined {
      const result = followRefs(document, value)
      if (typeof result === "string") {
        const message = `[ardo:openapi] ${where}: ${result} The entry is omitted.`
        if (!warned.has(message)) console.warn(message)
        warned.add(message)
        return undefined
      }
      return result as T
    },
  }
}

/** Returns the resolved object, or a description of why it can't be resolved. */
function followRefs(document: object, value: object): object | string {
  let current: unknown = value
  const overrides: Overrides = {}
  const seen = new Set<string>()
  while (isReference(current)) {
    const ref = current.$ref
    // The outermost Reference Object's description and summary win.
    overrides.description ??= current.description
    overrides.summary ??= current.summary
    if (!ref.startsWith("#")) {
      return `external $ref "${ref}" is not supported, only local "#/components/..." references are.`
    }
    if (seen.has(ref)) return `$ref "${ref}" is circular.`
    seen.add(ref)
    current = lookupPointer(document, ref)
    if (!isObject(current)) return `$ref "${ref}" does not resolve to an object.`
  }
  return applyOverrides(current as object, overrides)
}

function applyOverrides(value: object, overrides: Overrides): object {
  if (overrides.description == null && overrides.summary == null) return value
  return {
    ...value,
    ...(overrides.description == null ? {} : { description: overrides.description }),
    ...(overrides.summary == null ? {} : { summary: overrides.summary }),
  }
}

function isObject(value: unknown): value is object {
  return typeof value === "object" && value != null && !Array.isArray(value)
}

function isReference(value: unknown): value is Reference {
  return isObject(value) && "$ref" in value && typeof value.$ref === "string"
}

/** Follows a JSON Pointer in a URI fragment, such as `#/components/schemas/a~1b`. */
function lookupPointer(document: object, ref: string): unknown {
  let pointer: string
  try {
    pointer = decodeURIComponent(ref.slice(1))
  } catch {
    return undefined
  }
  if (!pointer.startsWith("/")) return undefined
  let current: unknown = document
  for (const token of pointer.slice(1).split("/")) {
    const key = token.replaceAll("~1", "/").replaceAll("~0", "~")
    // Arrays are containers too, as in `#/paths/~1pets/get/parameters/0`.
    if (typeof current !== "object" || current == null || !Object.hasOwn(current, key))
      return undefined
    current = (current as Record<string, unknown>)[key]
  }
  return current
}
