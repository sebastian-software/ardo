import { execFile } from "node:child_process"
import { rmSync } from "node:fs"
import { copyFile, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises"
import { hostname } from "node:os"
import path from "node:path"
import { promisify } from "node:util"

import {
  checksum,
  isMissing,
  isRecord,
  isSafeRelativeName,
  readAssets,
  readObject,
  safeStat,
} from "./snapshot-files"
import type { VersionFolder } from "./version-snapshots"

const run = promisify(execFile)
const metadataName = "snapshots.json"
/** The lock and work folder of a snapshot that is being written. */
export const snapshotLockName = ".ardo-snapshot"
const lockFileName = "lock.json"

type SnapshotLock = { pid: number; hostname: string; startedAt: string }

async function tar(args: string[]): Promise<string> {
  try {
    const { stdout } = await run("tar", args, {
      env: { ...process.env, TAR_OPTIONS: undefined },
      maxBuffer: 16 * 1024 * 1024,
    })
    return stdout
  } catch (error) {
    if (isMissing(error))
      throw new Error("Install tar to create or restore version archives.", { cause: error })
    throw error
  }
}

async function assertArchive(archive: string, version: VersionFolder, assets: string[]) {
  const listed = await tar(["-tzf", archive])
  for (const item of listed.trimEnd().split("\n")) {
    const name = item.replace(/^\.\//u, "").replace(/\/$/u, "")
    if (
      !isSafeRelativeName(name) ||
      (name !== version.folder && !name.startsWith(`${version.folder}/`) && !assets.includes(name))
    ) {
      throw new Error(
        `Snapshot archive for "${version.id}" contains an unexpected path ${JSON.stringify(name)}.`
      )
    }
  }
  const types = await tar(["-tvzf", archive])
  if (
    types
      .trimEnd()
      .split("\n")
      .some((entry) => !/^[d-]/u.test(entry))
  ) {
    throw new Error(
      `Snapshot archive for "${version.id}" must contain only regular files and directories.`
    )
  }
}

type ArchiveRequest = {
  snapshots: string
  client: string
  version: VersionFolder
  assets: string[]
}

export async function archiveSnapshot(request: ArchiveRequest): Promise<string> {
  const { snapshots } = request
  await mkdir(snapshots, { recursive: true })
  // Serialize metadata updates made by concurrent captures in the same directory.
  const temp = path.join(snapshots, snapshotLockName)
  await acquireSnapshotLock(temp)
  // Ctrl+C or a CI timeout would otherwise leave the lock behind and block every later snapshot.
  const release = () => rmSync(temp, { recursive: true, force: true })
  const onSignal = (signal: NodeJS.Signals) => {
    release()
    process.off("SIGINT", onSignal)
    process.off("SIGTERM", onSignal)
    process.kill(process.pid, signal)
  }
  process.on("SIGINT", onSignal)
  process.on("SIGTERM", onSignal)
  try {
    return await writeArchive(request, temp)
  } finally {
    process.off("SIGINT", onSignal)
    process.off("SIGTERM", onSignal)
    await rm(temp, { recursive: true, force: true })
  }
}

/**
 * Create the snapshot directory's lock, recording who holds it. A lock whose process on this
 * machine has ended is stale, for example after a crash, and is replaced.
 */
export async function acquireSnapshotLock(temp: string): Promise<void> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      await mkdir(temp)
      break
    } catch (error) {
      if (!(error instanceof Error && "code" in error && error.code === "EEXIST")) throw error
      const holder = await readSnapshotLock(temp)
      if (attempt === 0 && holder != null && !mayStillRun(holder)) {
        await rm(temp, { recursive: true, force: true })
        continue
      }
      throw new Error(lockedMessage(temp, holder), { cause: error })
    }
  }
  const lock: SnapshotLock = {
    pid: process.pid,
    hostname: hostname(),
    startedAt: new Date().toISOString(),
  }
  await writeFile(path.join(temp, lockFileName), `${JSON.stringify(lock)}\n`)
}

async function readSnapshotLock(temp: string): Promise<SnapshotLock | undefined> {
  try {
    const lock: unknown = JSON.parse(await readFile(path.join(temp, lockFileName), "utf8"))
    if (
      isRecord(lock) &&
      typeof lock.pid === "number" &&
      typeof lock.hostname === "string" &&
      typeof lock.startedAt === "string"
    ) {
      return { pid: lock.pid, hostname: lock.hostname, startedAt: lock.startedAt }
    }
  } catch {
    // A lock without a readable record is still being created, or comes from an older Ardo.
  }
  return undefined
}

/** `false` only when the holder ran on this machine and its process is gone. */
function mayStillRun(lock: SnapshotLock): boolean {
  if (lock.hostname !== hostname()) return true
  try {
    process.kill(lock.pid, 0)
    return true
  } catch (error) {
    return !(error instanceof Error && "code" in error && error.code === "ESRCH")
  }
}

function lockedMessage(temp: string, holder: SnapshotLock | undefined): string {
  const owner =
    holder == null
      ? ""
      : ` by process ${holder.pid} on ${holder.hostname}, started ${holder.startedAt}`
  return `Another snapshot is being written${owner}. If no "ardo version snapshot" is running, delete ${temp} and try again.`
}

async function writeArchive(request: ArchiveRequest, temp: string): Promise<string> {
  const { client, snapshots, version, assets } = request
  const archiveName = `${version.folder}.tar.gz`
  if ((await safeStat(snapshots, version.folder)) || (await safeStat(snapshots, archiveName))) {
    throw new Error(`A snapshot for "${version.id}" already exists in ${snapshots}.`)
  }
  const tempArchive = await createArchive(client, temp, { version, assets })
  const metadata = await readObject(snapshots, metadataName)
  const entry = { sha256: await checksum(tempArchive), ...(assets.length > 0 ? { assets } : {}) }
  const updated = { ...metadata, [version.id]: entry }
  const tempMetadata = path.join(temp, metadataName)
  await writeFile(tempMetadata, `${JSON.stringify(updated, null, 2)}\n`)
  const archive = path.join(snapshots, archiveName)
  await publishArchive({ archive, tempArchive, tempMetadata, snapshots })
  return archive
}

async function createArchive(
  client: string,
  temp: string,
  { version, assets }: Pick<ArchiveRequest, "version" | "assets">
): Promise<string> {
  const tempArchive = path.join(temp, "snapshot.tar.gz")
  const members = path.join(temp, "members")
  await writeFile(members, [version.folder, ...assets, ""].join("\0"))
  await tar(["-czf", tempArchive, "-C", client, "--null", "-T", members])
  await assertArchive(tempArchive, version, assets)
  return tempArchive
}

async function publishArchive(options: {
  archive: string
  tempArchive: string
  tempMetadata: string
  snapshots: string
}): Promise<void> {
  const { archive, tempArchive, tempMetadata, snapshots } = options
  await mkdir(path.dirname(archive), { recursive: true })
  await rename(tempArchive, archive)
  try {
    await rename(tempMetadata, path.join(snapshots, metadataName))
  } catch (error) {
    await rm(archive, { force: true })
    throw error
  }
}

export async function unpackSnapshot(
  snapshots: string,
  temporary: string,
  version: VersionFolder
): Promise<{ source: string; assets: string[] }> {
  const folder = await safeStat(snapshots, version.folder)
  if (folder?.isDirectory()) return { source: snapshots, assets: [] }
  const name = `${version.folder}.tar.gz`
  const archive = await safeStat(snapshots, name)
  if (!archive?.isFile()) {
    throw new Error(
      `Missing snapshot for "${version.id}" at ${path.join(snapshots, name)}. Build that version and run "ardo version snapshot ${version.id}" before switching versions.`
    )
  }
  const input = path.join(temporary, "archive.tar.gz")
  await copyFile(path.join(snapshots, name), input)
  const assets = await verifyArchive(input, snapshots, version)
  const source = path.join(temporary, "files")
  await mkdir(source)
  await tar(["-xzf", input, "-C", source])
  return { source, assets }
}

async function verifyArchive(
  input: string,
  snapshots: string,
  version: VersionFolder
): Promise<string[]> {
  const metadata = await readObject(snapshots, metadataName)
  const entry =
    metadata == null || !Object.hasOwn(metadata, version.id) ? undefined : metadata[version.id]
  if (!isRecord(entry) || typeof entry.sha256 !== "string") {
    throw new Error(
      `Missing checksum for "${version.id}" in ${path.join(snapshots, metadataName)}.`
    )
  }
  if ((await checksum(input)) !== entry.sha256) {
    throw new Error(`Snapshot checksum mismatch for "${version.id}".`)
  }
  const assets = readAssets(entry.assets)
  await assertArchive(input, version, assets)
  return assets
}
