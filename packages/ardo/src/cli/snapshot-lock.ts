import { randomUUID } from "node:crypto"
import { renameSync, rmSync } from "node:fs"
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises"
import { hostname } from "node:os"
import path from "node:path"
import { setTimeout as delay } from "node:timers/promises"

import { isRecord, statIfPresent } from "./snapshot-files"

/** The lock folder of a snapshot that is being written. Its work folders add `-work-<token>`. */
export const snapshotLockName = ".ardo-snapshot"
const lockFileName = "lock.json"

/** The process holding a lock, and a token that tells this lock from a later one. */
type SnapshotLock = { pid: number; hostname: string; startedAt: string; token: string }

/** The folder a capture writes its files into, named after its lock's token. */
export function workFolder(lock: string, token: string): string {
  return `${lock}-work-${token}`
}

/**
 * Release the lock and remove the work folder on Ctrl+C or a CI timeout, which would otherwise
 * leave the lock behind and block every later snapshot, and then end the process with the same
 * signal. While a snapshot is being published, a signal only waits for publication to finish.
 */
export function releaseOnInterrupt(lock: string, work: string) {
  let interrupted = false
  let publishing = false
  let deferredSignal: NodeJS.Signals | undefined
  const onSignal = (signal: NodeJS.Signals) => {
    if (publishing) {
      deferredSignal ??= signal
      return
    }
    dispose()
    interrupted = true
    releaseLockSync(lock)
    removeQuietly(work)
    process.kill(process.pid, signal)
  }
  function dispose() {
    process.off("SIGINT", onSignal)
    process.off("SIGTERM", onSignal)
  }
  process.on("SIGINT", onSignal)
  process.on("SIGTERM", onSignal)
  return {
    dispose,
    happened: () => interrupted,
    /** Run the publication, or its rollback, to its end under the lock. */
    async publish(step: () => Promise<void>): Promise<void> {
      // A capture that lost its lock to an interrupt must not overwrite the next one's snapshot.
      if (interrupted) throw new Error("The snapshot was interrupted before it was published.")
      publishing = true
      try {
        await step()
      } finally {
        publishing = false
      }
    },
    /** Send a signal that arrived during publication again, once the lock is released. */
    resendDeferredSignal() {
      if (deferredSignal != null) process.kill(process.pid, deferredSignal)
    },
  }
}

/**
 * Release a lock by moving it aside first. Removing it in place could delete its owner record
 * and then fail on the folder, leaving a lock no one can take over. A lock that cannot be moved
 * keeps its record, so it is taken over once its process has ended.
 */
export async function releaseLock(lock: string): Promise<void> {
  const released = releasedFolder(lock)
  if (await moveAside(lock, released)) await removeIfPossible(released)
}

/**
 * Windows refuses to rename a folder while another process has a file in it open, as a capture
 * does for a moment when it reads `lock.json` to check the lock. Those reads end quickly, so the
 * rename is retried. There is deliberately no fallback to removing the lock in place: that could
 * delete its record and then fail on the folder, leaving a lock no one can take over. A lock that
 * still cannot be moved keeps its record, so it is released or taken over on a later attempt.
 */
async function moveAside(lock: string, released: string): Promise<boolean> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      await rename(lock, released)
      return true
    } catch (error) {
      if (!isBusy(error) || attempt === moveAttempts) return false
      await delay(10 * attempt)
    }
  }
}

const moveAttempts = 10

function isBusy(error: unknown): boolean {
  return (
    error instanceof Error &&
    "code" in error &&
    (error.code === "EPERM" || error.code === "EBUSY" || error.code === "EACCES")
  )
}

/** Release a lock from a signal handler, which cannot wait for a rename to be retried. */
function releaseLockSync(lock: string): void {
  const released = releasedFolder(lock)
  try {
    renameSync(lock, released)
  } catch {
    return
  }
  removeQuietly(released)
}

function releasedFolder(lock: string): string {
  return `${lock}-released-${randomUUID()}`
}

/** Remove a folder from a signal handler, which must never throw. */
function removeQuietly(folder: string): void {
  try {
    rmSync(folder, { recursive: true, force: true, maxRetries: 3, retryDelay: 10 })
  } catch {
    // A released lock or a work folder is never read, so one left behind does no harm.
  }
}

/** Remove a folder that is never read again, which a `tar` may still write into. */
export async function removeIfPossible(folder: string): Promise<void> {
  try {
    await rm(folder, { recursive: true, force: true, maxRetries: 3, retryDelay: 10 })
  } catch {
    // A released lock or a work folder is never read, so one left behind does no harm.
  }
}

/**
 * Create the snapshot directory's lock, recording who holds it. A lock whose process on this
 * machine has ended is stale, for example after a crash, and is replaced. Returns the lock's token.
 */
export async function acquireSnapshotLock(temp: string): Promise<string> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      await mkdir(temp)
      break
    } catch (error) {
      if (!(error instanceof Error && "code" in error && error.code === "EEXIST")) throw error
      const holder = await readSnapshotLock(temp)
      if (holder == null || mayStillRun(holder) || attempt === maxLockAttempts) {
        throw new Error(await lockedMessage(temp, holder), { cause: error })
      }
      await takeOverStaleLock(temp, holder)
    }
  }
  const lock: SnapshotLock = {
    pid: process.pid,
    hostname: hostname(),
    startedAt: new Date().toISOString(),
    token: randomUUID(),
  }
  await writeFile(path.join(temp, lockFileName), `${JSON.stringify(lock)}\n`)
  return lock.token
}

const maxLockAttempts = 3
const generatedToken = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/u

/**
 * Remove a stale lock while holding a second lock, so that of several processes that found it
 * stale only one removes it, and none removes the fresh lock another one created after that.
 */
async function takeOverStaleLock(temp: string, stale: SnapshotLock): Promise<void> {
  const guard = takeoverGuard(temp)
  try {
    await mkdir(guard)
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "EEXIST") return
    throw error
  }
  try {
    // Only the guard's holder removes a stale lock, so this one cannot change before `rm`.
    const current = await readSnapshotLock(temp)
    if (current?.token === stale.token) {
      await releaseLock(temp)
      // The token comes from a file on disk: only one this code generated names a work folder.
      if (generatedToken.test(stale.token)) await removeIfPossible(workFolder(temp, stale.token))
    }
  } finally {
    await rm(guard, { recursive: true, force: true })
  }
}

function takeoverGuard(temp: string): string {
  return `${temp}-takeover`
}

async function readSnapshotLock(temp: string): Promise<SnapshotLock | undefined> {
  try {
    const lock: unknown = JSON.parse(await readFile(path.join(temp, lockFileName), "utf8"))
    if (
      isRecord(lock) &&
      typeof lock.pid === "number" &&
      typeof lock.hostname === "string" &&
      typeof lock.startedAt === "string" &&
      typeof lock.token === "string"
    ) {
      return {
        pid: lock.pid,
        hostname: lock.hostname,
        startedAt: lock.startedAt,
        token: lock.token,
      }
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

async function lockedMessage(temp: string, holder: SnapshotLock | undefined): Promise<string> {
  const owner =
    holder == null
      ? ""
      : ` by process ${holder.pid} on ${holder.hostname}, started ${holder.startedAt}`
  // A process killed while taking over a stale lock leaves its guard behind as well.
  const guard = takeoverGuard(temp)
  const folders = (await statIfPresent(guard)) == null ? temp : `${temp} and ${guard}`
  return `Another snapshot is being written${owner}. If no "ardo version snapshot" is running, delete ${folders} and try again.`
}
