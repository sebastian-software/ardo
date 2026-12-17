import { type Dirent, lstatSync, statSync } from "node:fs"
import path from "node:path"

import { isPathInsideDirectory } from "./path-utils"

/** How a route scan treats one directory entry. */
export type RouteEntryKind = "directory" | "file" | "linked-directory"

const warnedLinks = new Set<string>()

/**
 * Classify a directory entry for a route scan. Pages in a linked folder (a symbolic link or
 * Windows junction) would load from a path outside the routes directory, where relative links
 * and the project boundary no longer apply, so linked folders are skipped with a warning.
 * Linked files stay routes.
 */
export function routeEntryKind(entry: Dirent, fullPath: string): RouteEntryKind {
  if (entry.isDirectory()) return "directory"
  if (!entry.isSymbolicLink() || !isDirectory(fullPath)) return "file"
  warnLinkedDirectory(fullPath)
  return "linked-directory"
}

/** Whether a folder the scan would open by name is a linked folder; warns once when it is. */
export function isLinkedDirectory(fullPath: string): boolean {
  if (lstatSync(fullPath, { throwIfNoEntry: false })?.isSymbolicLink() !== true) return false
  if (!isDirectory(fullPath)) return false
  warnLinkedDirectory(fullPath)
  return true
}

/**
 * Whether a file below the routes directory sits in a linked folder that route scans ignore.
 * Only the folders between the file and the routes directory count; a linked file does not.
 */
export function isInsideLinkedDirectory(filePath: string, routesDir: string): boolean {
  const root = path.resolve(routesDir)
  for (
    let dir = path.dirname(path.resolve(filePath));
    dir !== root && isPathInsideDirectory(dir, root);
    dir = path.dirname(dir)
  ) {
    if (lstatSync(dir, { throwIfNoEntry: false })?.isSymbolicLink() === true) return true
  }
  return false
}

function isDirectory(fullPath: string): boolean {
  try {
    return statSync(fullPath).isDirectory()
  } catch {
    // A broken or circular link names no folder.
    return false
  }
}

function warnLinkedDirectory(fullPath: string): void {
  if (warnedLinks.has(fullPath)) return
  warnedLinks.add(fullPath)
  console.warn(
    `[ardo] Ignoring the linked folder "${fullPath}": Ardo does not follow folder links in the routes directory. To publish Markdown from another folder, add it as a \`content\` source in the Ardo config.`
  )
}
