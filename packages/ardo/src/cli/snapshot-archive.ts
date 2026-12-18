import { execFile } from "node:child_process"
import { copyFile, mkdir, rename, rm, writeFile } from "node:fs/promises"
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
import {
  acquireSnapshotLock,
  releaseOnInterrupt,
  removeIfPossible,
  snapshotLockName,
  workFolder,
} from "./snapshot-lock"
import type { VersionFolder } from "./version-snapshots"

const run = promisify(execFile)
const metadataName = "snapshots.json"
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
  // Windows' tar ends its listing lines with CRLF.
  for (const item of listed.trimEnd().split(/\r?\n/u)) {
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
      .split(/\r?\n/u)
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
  const lock = path.join(snapshots, snapshotLockName)
  const token = await acquireSnapshotLock(lock)
  // The lock folder holds only its owner record. Each capture writes into a folder of its own, so
  // a `tar` that outlives an interrupted capture cannot touch the files of the next one.
  const work = workFolder(lock, token)
  const interrupt = releaseOnInterrupt([lock, work])
  try {
    await mkdir(work)
    return await writeArchive(request, work, interrupt.assertNotInterrupted)
  } finally {
    interrupt.dispose()
    if (interrupt.happened()) {
      // The lock may belong to another capture by now: remove only this capture's own folder.
      await removeIfPossible(work)
    } else {
      await rm(work, { recursive: true, force: true })
      await rm(lock, { recursive: true, force: true })
    }
  }
}

async function writeArchive(
  request: ArchiveRequest,
  work: string,
  assertLocked: () => void
): Promise<string> {
  const { client, snapshots, version, assets } = request
  const archiveName = `${version.folder}.tar.gz`
  if ((await safeStat(snapshots, version.folder)) || (await safeStat(snapshots, archiveName))) {
    throw new Error(`A snapshot for "${version.id}" already exists in ${snapshots}.`)
  }
  const tempArchive = await createArchive(client, work, { version, assets })
  const metadata = await readObject(snapshots, metadataName)
  const entry = { sha256: await checksum(tempArchive), ...(assets.length > 0 ? { assets } : {}) }
  const updated = { ...metadata, [version.id]: entry }
  const tempMetadata = path.join(work, metadataName)
  await writeFile(tempMetadata, `${JSON.stringify(updated, null, 2)}\n`)
  const archive = path.join(snapshots, archiveName)
  await publishArchive({ archive, tempArchive, tempMetadata, snapshots, assertLocked })
  return archive
}

async function createArchive(
  client: string,
  work: string,
  { version, assets }: Pick<ArchiveRequest, "version" | "assets">
): Promise<string> {
  const tempArchive = path.join(work, "snapshot.tar.gz")
  const members = path.join(work, "members")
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
  assertLocked: () => void
}): Promise<void> {
  const { archive, tempArchive, tempMetadata, snapshots, assertLocked } = options
  await mkdir(path.dirname(archive), { recursive: true })
  // A capture that lost its lock to an interrupt must not overwrite what the next one publishes.
  assertLocked()
  await rename(tempArchive, archive)
  try {
    assertLocked()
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
