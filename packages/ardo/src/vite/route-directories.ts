import { type Dirent, realpathSync, statSync } from "node:fs"
import path from "node:path"

/**
 * Real paths of the folders a route scan is inside, outermost first. The last one is the folder
 * being read.
 */
export type DirectoryTrail = readonly string[]

export function startDirectoryTrail(dir: string): DirectoryTrail {
  try {
    return [realpathSync(dir)]
  } catch {
    return [path.resolve(dir)]
  }
}

/**
 * The trail inside a folder entry, or `undefined` when the entry is no folder. A linked folder
 * (a symbolic link or Windows junction) is followed like a real one, as linked files are.
 * A link back to a folder the scan is already inside would never end, so it fails the scan.
 */
export function enterDirectory(
  entry: Dirent,
  fullPath: string,
  trail: DirectoryTrail
): DirectoryTrail | undefined {
  if (entry.isDirectory()) {
    return [...trail, path.join(trail.at(-1) ?? path.dirname(fullPath), entry.name)]
  }
  if (!entry.isSymbolicLink()) return undefined
  let target: string
  try {
    if (!statSync(fullPath).isDirectory()) return undefined
    target = realpathSync(fullPath)
  } catch {
    // A broken or circular link names no folder, like a broken file link names no page.
    return undefined
  }
  if (trail.includes(target)) {
    throw new Error(
      `[ardo] The folder link "${fullPath}" points to "${target}", which contains the link itself. Remove the link or point it at a folder outside the routes it belongs to.`
    )
  }
  return [...trail, target]
}
