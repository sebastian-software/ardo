import type { DocumentationVersioningConfig } from "./types"

import { joinUrlPath, normalizeBasePath, trimSlashes } from "../shared/url"

export function resolveVersioningConfig(
  versioning: DocumentationVersioningConfig | false | undefined,
  deploymentBase: string
): DocumentationVersioningConfig | false {
  if (versioning == null || versioning === false) {
    return false
  }

  return {
    ...(versioning.directories == null ? {} : { directories: versioning.directories }),
    current: versioning.current,
    rootRedirect: versioning.rootRedirect ?? versioning.directories == null,
    versions: versioning.versions.map((version) => ({
      ...version,
      label: version.label ?? version.id,
      path: joinUrlPath(deploymentBase, version.path),
    })),
  }
}

export function resolveVersionedBase(
  deploymentBase: string,
  versioning: DocumentationVersioningConfig | false
): string {
  if (versioning === false || versioning.directories != null) {
    return normalizeBasePath(deploymentBase)
  }

  return getCurrentVersion(versioning)?.path ?? normalizeBasePath(deploymentBase)
}

export function getCurrentVersion(versioning: DocumentationVersioningConfig) {
  return versioning.versions.find((version) => version.id === versioning.current)
}

/** Directory boundaries apply to all descendants and never to sibling prefixes. */
export function isVersionedRoute(
  routePath: string,
  versioning: DocumentationVersioningConfig | false | undefined
): boolean {
  if (versioning == null || versioning === false) return false
  if (versioning.directories == null) return true
  const pathname = trimSlashes(routePath)
  return versioning.directories.some((directory) => {
    const prefix = trimSlashes(directory)
    return pathname === prefix || pathname.startsWith(`${prefix}/`)
  })
}
