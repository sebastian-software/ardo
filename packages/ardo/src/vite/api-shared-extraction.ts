import fs from "node:fs/promises"

import type { NativeApiProject } from "../api/native-project"
import type { NativeApiDocsConfig, NativeApiExtraction } from "../api/types"

export type SharedExtraction = {
  /** Plugin instances whose server uses the live compiler; the last one closes it. */
  holders: Set<object>
  project: NativeApiProject | undefined
  result: Promise<NativeApiExtraction>
  /** Size and modification time of each input when a build stopped the compiler. */
  inputs?: Map<string, string>
}

/**
 * Separate Vite environments and repeated config evaluation can create new
 * plugin instances for the same project.
 * Only the first instance per project runs the native compiler; later ones
 * reuse its result, and a build stops the compiler as soon as it has one.
 */
const sharedExtractions = new Map<string, SharedExtraction>()

export function getSharedExtraction(config: NativeApiDocsConfig): SharedExtraction | undefined {
  return sharedExtractions.get(extractionKey(config))
}

/**
 * The shared extraction for a new plugin instance. A finished build's result is
 * only reused while its inputs are unchanged, so a later build or development
 * server in the same process does not publish stale pages.
 */
export async function reuseSharedExtraction(
  config: NativeApiDocsConfig
): Promise<SharedExtraction | undefined> {
  const entry = getSharedExtraction(config)
  if (entry?.inputs == null) return entry
  const current = await fingerprintInputs([...entry.inputs.keys()])
  if ([...entry.inputs].every(([file, stamp]) => current.get(file) === stamp)) return entry
  if (getSharedExtraction(config) === entry) forgetSharedExtraction(config)
  // Another instance may have started a new extraction during the check.
  return getSharedExtraction(config)
}

/** Remember the inputs of a result whose compiler stops, so later reuse can verify them. */
export async function recordSharedInputs(entry: SharedExtraction, files: string[]): Promise<void> {
  entry.inputs = await fingerprintInputs(files)
}

/** Start the compiler for a project and share its first extraction with later instances. */
export function registerSharedExtraction(
  config: NativeApiDocsConfig,
  holder: object,
  project: NativeApiProject
): SharedExtraction {
  const entry: SharedExtraction = {
    holders: new Set([holder]),
    project,
    result: project.extract(),
  }
  sharedExtractions.set(extractionKey(config), entry)
  return entry
}

export function forgetSharedExtraction(config: NativeApiDocsConfig): void {
  sharedExtractions.delete(extractionKey(config))
}

function extractionKey(config: NativeApiDocsConfig): string {
  return JSON.stringify({ tsconfig: config.tsconfig, entryPoints: config.entryPoints })
}

async function fingerprintInputs(files: string[]): Promise<Map<string, string>> {
  const stamps = await Promise.all(
    files.map(async (file) => {
      const stats = await fs.stat(file, { bigint: true }).catch(() => null)
      return [file, stats == null ? "missing" : `${stats.size}:${stats.mtimeNs}`] as const
    })
  )
  return new Map(stamps)
}
