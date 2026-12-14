import { writeFileSync } from "node:fs"
import path from "node:path"

import type { ResolvedConfig } from "../config/types"
import { getCurrentVersion } from "../config/versioning"

export const SNAPSHOT_BUILD_MANIFEST = "ardo-snapshot.json"

export type SnapshotBuild = { file: string; id: string; path: string; base: string }

export function snapshotBuild(
  config: ResolvedConfig | undefined,
  serverDir: string
): SnapshotBuild | undefined {
  if (config == null || config.versioning === false) return
  const current = getCurrentVersion(config.versioning)
  if (current == null) return
  return {
    file: path.join(serverDir, SNAPSHOT_BUILD_MANIFEST),
    id: current.id,
    path: current.path,
    base: config.deploymentBase,
  }
}

export function writeSnapshotBuild(
  { file, ...version }: SnapshotBuild,
  rootAssets: string[],
  chunks: string[]
): void {
  writeFileSync(
    file,
    JSON.stringify({ ...version, assets: [...new Set([...rootAssets, ...chunks])].sort() })
  )
}
