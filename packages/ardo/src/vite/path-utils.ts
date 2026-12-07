import path from "node:path"

export function resolveRoutesDir(root: string, routesDirOption: string | undefined): string {
  return path.resolve(root, routesDirOption ?? path.join("app", "routes"))
}

export function isPathInsideDirectory(filePath: string, directory: string): boolean {
  const normalizedFilePath = normalizePath(filePath)
  const normalizedDirectory = trimTrailingSlashes(normalizePath(directory))
  return (
    normalizedFilePath === normalizedDirectory ||
    normalizedFilePath.startsWith(`${normalizedDirectory}/`)
  )
}

export function normalizePath(filePath: string): string {
  return filePath.replaceAll("\\", "/")
}

export function stripTrailingExtension(filePath: string, extension: string): string {
  return filePath.endsWith(extension) ? filePath.slice(0, -extension.length) : filePath
}

function trimTrailingSlashes(value: string): string {
  let end = value.length
  while (end > 0 && value[end - 1] === "/") {
    end -= 1
  }
  return value.slice(0, end)
}

/** Validate route-derived output names before URL normalization or filesystem joins. */
export function assertRouteSegments(value: string): void {
  if (
    value
      .split("/")
      .some(
        (segment) =>
          segment === "" ||
          /^(?:\.|%2e){1,2}$/iu.test(segment) ||
          /[\\#?\p{Cc}]|%2f|%5c/iu.test(segment)
      )
  ) {
    throw new Error(`[ardo] Invalid route path segment in ${JSON.stringify(value)}.`)
  }
}

export function routeFileStem(file: string, extension: string): string {
  const stem = stripTrailingExtension(file, extension).split(path.sep).join("/")
  assertRouteSegments(stem)
  return stem
}
