import { constants } from "node:fs"
import { copyFile, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import path from "node:path"
import type { ViteBuilder } from "vite"

import type { ResolvedConfig } from "../config/types"
import { readArdoProjectState } from "../vite/project-state"
import { SNAPSHOT_BUILD_MANIFEST } from "../vite/snapshot-build"
import { archiveSnapshot, unpackSnapshot } from "./snapshot-archive"
import {
  assertSeparateSnapshotDirectory,
  checksum,
  isSafeRelativeName,
  listTree,
  overlaps,
  readAssets,
  readObject,
  safeStat,
} from "./snapshot-files"

export const defaultSnapshotsDir = "version-snapshots"
export type VersionFolder = { id: string; folder: string; locales?: string[] }

function relativeVersionFolder(versionPath: string, base: string): string {
  const folder = versionPath.slice(base.length).replace(/\/$/u, "")
  if (
    !versionPath.startsWith(base) ||
    !versionPath.endsWith("/") ||
    (versionPath !== base && !isSafeRelativeName(folder))
  ) {
    throw new Error(
      `Invalid snapshot version path ${JSON.stringify(versionPath)} for base ${base}.`
    )
  }
  return folder
}

export function snapshotVersionFolders(config: ResolvedConfig | undefined): {
  current: VersionFolder
  retained: VersionFolder[]
} {
  if (!config || config.versioning === false) {
    throw new Error("Configure versioning in the Ardo project before using snapshots.")
  }
  const { current, versions } = config.versioning
  const folders = versions.map(({ id, path: versionPath, locales }) => ({
    id,
    locales,
    folder: relativeVersionFolder(versionPath, config.deploymentBase),
  }))
  const currentFolder = folders.find(({ id }) => id === current)
  if (currentFolder == null) throw new Error(`Unknown current version "${current}".`)
  for (const [index, version] of folders.entries()) {
    if (version.id !== current && version.folder === "") {
      throw new Error(`Retained version "${version.id}" needs its own path, such as /v1/.`)
    }
    const names = folders.slice(0, index).map(({ folder }) => folder)
    if (
      version.folder !== "" &&
      names.some((name) => name !== "" && overlaps(name, version.folder))
    ) {
      throw new Error(`Snapshot version folders overlap at "${version.folder}".`)
    }
  }
  return { current: currentFolder, retained: folders.filter(({ id }) => id !== current) }
}

async function requireHomepage(directory: string, version: VersionFolder): Promise<void> {
  const homes = ["index.html", ...(version.locales ?? []).map((locale) => `${locale}/index.html`)]
  for (const home of homes) {
    const name = version.folder === "" ? home : `${version.folder}/${home}`
    const entry = await safeStat(directory, name)
    if (entry?.isFile() && entry.size > 0) return
  }
  throw new Error(
    `No nonempty index.html for "${version.id}" in ${path.join(directory, version.folder)}.`
  )
}

export async function captureVersionSnapshot(options: {
  id: string
  snapshots: string
  client: string
  server: string
  version: VersionFolder
  deploymentBase: string
}): Promise<string> {
  const { id, snapshots, client, server, version, deploymentBase } = options
  const build = await readObject(server, SNAPSHOT_BUILD_MANIFEST)
  if (
    build?.id !== id ||
    version.id !== id ||
    build.base !== deploymentBase ||
    typeof build.path !== "string" ||
    relativeVersionFolder(build.path, deploymentBase) !== version.folder
  ) {
    throw new Error(
      `The current build is not for "${id}". Select that version and run "ardo build" first.`
    )
  }
  const clientManifest = await readObject(client, "versions.json")
  if (clientManifest?.current !== id) {
    throw new Error(`The client build is not for "${id}". Run "ardo build" first.`)
  }
  if (version.folder === "") {
    throw new Error(`Version "${id}" needs its own path, such as /v1/, to create a snapshot.`)
  }
  await requireHomepage(client, version)
  await listTree(client, version.folder)
  const assets = readAssets(build.assets).filter((name) => !name.startsWith(`${version.folder}/`))
  await assertAssetFiles(client, assets)
  return archiveSnapshot({ snapshots, client, version, assets })
}

async function assertAssetFiles(client: string, assets: string[]) {
  for (const asset of assets) {
    const entry = await safeStat(client, asset)
    if (!entry?.isFile()) throw new Error(`Missing build asset ${path.join(client, asset)}.`)
  }
}

type CopyEntry = { from: string; to: string }

type RestoreOptions = {
  snapshots: string
  client: string
  current: VersionFolder
  retained: VersionFolder[]
}

export async function restoreVersionSnapshots(options: RestoreOptions): Promise<void> {
  const { client, current } = options
  await requireHomepage(client, current)
  const temporary = await mkdtemp(path.join(path.dirname(client), ".ardo-snapshots-"))
  try {
    const plan = await prepareRestore(options, temporary)
    const noJekyll = await safeStat(client, ".nojekyll")
    for (const { from, to } of plan.values()) {
      await mkdir(path.dirname(to), { recursive: true })
      await copyFile(from, to, constants.COPYFILE_EXCL)
    }
    if (!noJekyll) await writeFile(path.join(client, ".nojekyll"), "", { flag: "wx" })
  } finally {
    await rm(temporary, { recursive: true, force: true })
  }
}

async function prepareRestore(
  { snapshots, client, current, retained }: RestoreOptions,
  temporary: string
) {
  const folders = [current, ...retained].map(({ folder }) => folder).filter(Boolean)
  const plan = new Map<string, CopyEntry>()
  for (const [index, version] of retained.entries()) {
    if (await safeStat(client, version.folder)) {
      throw new Error(`Snapshot folder "${version.folder}" overlaps the current build.`)
    }
    const work = path.join(temporary, String(index))
    await mkdir(work)
    const { source, assets } = await unpackSnapshot(snapshots, work, version)
    await requireHomepage(source, version)
    assertSharedAssets(assets, folders)
    for (const name of [...(await listTree(source, version.folder)), ...assets]) {
      await planFile(plan, { client, source, name })
    }
  }
  assertPlannedDirectories(plan)
  return plan
}

function assertPlannedDirectories(plan: Map<string, CopyEntry>) {
  for (const name of plan.keys()) {
    for (
      let parent = path.posix.dirname(name);
      parent !== ".";
      parent = path.posix.dirname(parent)
    ) {
      if (plan.has(parent))
        throw new Error(`Snapshot file "${parent}" conflicts with directory "${name}".`)
    }
  }
}

function assertSharedAssets(assets: string[], folders: string[]): void {
  for (const asset of assets) {
    if (asset === ".nojekyll" || folders.some((folder) => overlaps(folder, asset))) {
      throw new Error(`Shared asset "${asset}" overlaps a version folder.`)
    }
  }
}

async function planFile(
  plan: Map<string, CopyEntry>,
  { client, source, name }: { client: string; source: string; name: string }
) {
  const from = path.join(source, name)
  const to = path.join(client, name)
  const sourceFile = await safeStat(source, name)
  if (!sourceFile?.isFile()) {
    throw new Error(`Missing snapshot file ${from}.`)
  }
  const existing = await safeStat(client, name)
  const previous = plan.get(name)
  if (existing != null || previous != null) {
    if (
      existing?.isDirectory() ||
      (await checksum(previous?.from ?? to)) !== (await checksum(from))
    ) {
      throw new Error(`Snapshot asset "${name}" conflicts with another build or snapshot.`)
    }
    return
  }
  plan.set(name, { from, to })
}

export async function resolveSnapshotRestore(builder: ViteBuilder, directory: string) {
  const { root, publicDir, plugins } = builder.config
  const clientConfig = builder.environments.client.config.build
  const serverConfig = builder.environments.ssr.config.build
  const client = path.resolve(root, clientConfig.outDir)
  const server = path.resolve(root, serverConfig.outDir)
  const snapshots = await assertSeparateSnapshotDirectory(path.resolve(root, directory), [
    client,
    server,
    ...(publicDir === "" ? [] : [publicDir]),
  ])
  if (clientConfig.emptyOutDir === false) {
    throw new Error("--snapshots requires a clean client build. Remove --no-emptyOutDir.")
  }
  const versions = snapshotVersionFolders(readArdoProjectState(plugins)?.resolvedConfig)
  return { snapshots, client, ...versions }
}
