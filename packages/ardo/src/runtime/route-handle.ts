import type { PageFrontmatter } from "../config/types"

import { suggestOptionName } from "../config/option-keys"

/** Built-in layout controls exported as `handle` by a route. */
export type ArdoRouteHandle = Pick<PageFrontmatter, "layout" | "fullWidth" | "contentWidth"> & {
  /** Set to false to render the page without the default Ardo shell. */
  chrome?: boolean
}

type PageHandle = ArdoRouteHandle & Readonly<Record<string, unknown>>

/** Preserve site-owned data and expose only valid values for the built-in layout controls. */
export function readRouteHandle(handle: unknown): PageHandle | undefined {
  if (!isHandleObject(handle)) return
  const { layout, chrome, fullWidth, contentWidth, ...custom } = handle
  return {
    ...custom,
    ...(isLayout(layout) ? { layout } : {}),
    ...(typeof chrome === "boolean" ? { chrome } : {}),
    ...(typeof fullWidth === "boolean" ? { fullWidth } : {}),
    ...(isContentWidth(contentWidth) ? { contentWidth } : {}),
  }
}

const handleFields = {
  layout: isLayout,
  chrome: (value) => typeof value === "boolean",
  fullWidth: (value) => typeof value === "boolean",
  contentWidth: isContentWidth,
} satisfies Record<keyof ArdoRouteHandle, (value: unknown) => boolean>

export function routeHandleDiagnostics(handle: unknown): string[] {
  if (handle === undefined) return []
  if (!isHandleObject(handle)) return ["Route handle must be an object."]
  const keys = Object.keys(handleFields)
  const diagnostics: string[] = []
  for (const [key, value] of Object.entries(handle)) {
    if (!isKnownHandleField(key)) {
      const suggestion = suggestOptionName(key, keys)
      diagnostics.push(
        `Unknown route handle key ${JSON.stringify(key)}.${suggestion == null ? "" : ` Did you mean ${JSON.stringify(suggestion)}?`}`
      )
    } else if (value !== undefined && !handleFields[key](value)) {
      const received = typeof value === "string" ? JSON.stringify(value) : typeof value
      diagnostics.push(`Invalid value for route handle key ${JSON.stringify(key)}: ${received}.`)
    }
  }
  return diagnostics
}

function isKnownHandleField(key: string): key is keyof ArdoRouteHandle {
  return Object.hasOwn(handleFields, key)
}

function isHandleObject(handle: unknown): handle is Record<string, unknown> {
  return typeof handle === "object" && handle !== null && !Array.isArray(handle)
}

function isLayout(value: unknown): value is ArdoRouteHandle["layout"] {
  return value === "bare" || value === "default"
}

function isContentWidth(value: unknown): value is ArdoRouteHandle["contentWidth"] {
  return value === "reading" || value === "page"
}
