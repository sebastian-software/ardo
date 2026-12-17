import { createContext } from "react"

import type { SerializedClientConfig } from "../config/types"
import type { ArdoMetaDescriptor } from "./page-context"

import { collapseSlashes } from "../shared/url"

export const DEFAULT_NOT_FOUND_TITLE = "Page not found"

export const ArdoNotFoundDocumentContext = createContext<{
  recordTitle?: (label: string) => void
  updateTitle?: (label: string) => void
} | null>(null)

/**
 * Resolve a missing public URL to the logical path used by the root and its links. Repeated
 * slashes collapse first, so a request such as `/base//other.host/page` cannot yield a page path
 * that reads as a protocol-relative URL.
 */
export function resolveNotFoundLocation(
  requestedPathname: string,
  config: Pick<SerializedClientConfig, "base" | "deploymentBase" | "i18n" | "lang" | "versioning">
) {
  const pathname = collapseSlashes(requestedPathname)
  const versions = config.versioning === false ? [] : config.versioning.versions
  const version = versions
    .filter(
      ({ path: versionPath }) =>
        pathname.startsWith(versionPath) || pathname === versionPath.slice(0, -1)
    )
    .sort((a, b) => b.path.length - a.path.length)[0]
  const prefix = version?.path ?? config.deploymentBase
  const base =
    config.versioning !== false && config.versioning.directories == null
      ? (version?.path ?? config.base)
      : config.deploymentBase
  const path =
    `/${pathname.startsWith(prefix) ? pathname.slice(prefix.length) : ""}`.replace(/\/+$/u, "") ||
    "/"
  const first = path.split("/")[1]
  const i18n = config.i18n
  const locale =
    i18n === false
      ? config.lang
      : (i18n.locales.find(({ id }) => id === first)?.id ?? i18n.defaultLocale)
  return { path: path === "/404.html" ? "/404" : path, base, locale }
}

export function formatNotFoundTitle(meta: ArdoMetaDescriptor[], label = DEFAULT_NOT_FOUND_TITLE) {
  const title = meta.find(
    (item): item is { title: string } => "title" in item && !("tagName" in item)
  )
  return title?.title ? `${label} | ${title.title}` : label
}

export function withNotFoundTitle(meta: ArdoMetaDescriptor[], label?: string) {
  return [
    { title: formatNotFoundTitle(meta, label) },
    ...meta.filter((item) => !("title" in item) || "tagName" in item),
  ]
}
