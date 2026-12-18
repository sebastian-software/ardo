import { spawnSync } from "node:child_process"
import type * as nodeChildProcess from "node:child_process"
import { createHash, randomUUID } from "node:crypto"
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from "node:fs"
import type * as nodeFs from "node:fs"
import { rename } from "node:fs/promises"
import type * as nodeFsPromises from "node:fs/promises"
import { hostname, tmpdir } from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"

import { archiveSnapshot } from "./snapshot-archive"
import { acquireSnapshotLock, snapshotLockName } from "./snapshot-lock"

type ToolResult = { stdout: string; stderr: string }
type TarRun = (args: readonly string[], run: () => Promise<ToolResult>) => Promise<ToolResult>
/** Takes over the next `tar -czf` runs in order, for example to hold one while another starts. */
const tools = vi.hoisted(() => ({ creates: [] as TarRun[] }))

vi.mock("node:child_process", async (importOriginal) => {
  const actual = await importOriginal<typeof nodeChildProcess>()
  const { promisify } = await import("node:util")
  const run = promisify(actual.execFile)
  const execFile = Object.assign(
    (...args: Parameters<typeof actual.execFile>) => actual.execFile(...args),
    {
      [promisify.custom](file: string, args: readonly string[], options: object) {
        const next = () => run(file, args, options)
        const create = args[0] === "-czf" ? tools.creates.shift() : undefined
        return create == null ? next() : create(args, next)
      },
    }
  )
  return { ...actual, execFile }
})

vi.mock("node:fs", async (importOriginal) => {
  const actual = await importOriginal<typeof nodeFs>()
  return { ...actual, renameSync: vi.fn(actual.renameSync), rmSync: vi.fn(actual.rmSync) }
})

vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal<typeof nodeFsPromises>()
  return { ...actual, rename: vi.fn(actual.rename) }
})

let directory: string | undefined
afterEach(() => {
  tools.creates.length = 0
  vi.mocked(rmSync).mockReset()
  vi.mocked(renameSync).mockReset()
  vi.mocked(rename).mockReset()
  if (directory != null) rmSync(directory, { recursive: true, force: true })
  directory = undefined
})

function project() {
  directory = mkdtempSync(path.join(tmpdir(), "ardo-snapshot-archive-"))
  const client = path.join(directory, "client")
  const snapshots = path.join(directory, "version-snapshots")
  mkdirSync(path.join(client, "v1"), { recursive: true })
  writeFileSync(path.join(client, "v1/index.html"), "<h1>v1</h1>")
  const lock = path.join(snapshots, snapshotLockName)
  const request = { snapshots, client, version: { id: "v1", folder: "v1" }, assets: [] }
  return { lock, request, snapshots }
}

function leaveLock(lock: string, pid: number, token = `lock-${pid}`) {
  mkdirSync(lock, { recursive: true })
  writeFileSync(
    path.join(lock, "lock.json"),
    JSON.stringify({
      pid,
      hostname: hostname(),
      startedAt: "2026-01-01T00:00:00.000Z",
      token,
    })
  )
}

describe("archiveSnapshot", () => {
  it("replaces a lock left by a process that is gone", async () => {
    const { lock, request, snapshots } = project()
    const ended = spawnSync(process.execPath, ["-e", ""]).pid
    leaveLock(lock, ended)

    await expect(archiveSnapshot(request)).resolves.toBe(path.join(snapshots, "v1.tar.gz"))
    expect(existsSync(lock)).toBe(false)
  })

  it("lets only one of several processes take over the same stale lock", async () => {
    const { lock } = project()
    const ended = spawnSync(process.execPath, ["-e", ""]).pid
    for (let trial = 0; trial < 25; trial += 1) {
      rmSync(lock, { recursive: true, force: true })
      leaveLock(lock, ended)

      const results = await Promise.allSettled(
        Array.from({ length: 6 }, () => acquireSnapshotLock(lock))
      )

      expect(results.filter(({ status }) => status === "fulfilled")).toHaveLength(1)
      expect(JSON.parse(readFileSync(path.join(lock, "lock.json"), "utf8"))).toMatchObject({
        pid: process.pid,
      })
      expect(existsSync(`${lock}-takeover`)).toBe(false)
    }
  }, 30_000)

  it("names the lock folder while its process still runs", async () => {
    const { lock, request } = project()
    leaveLock(lock, process.pid)

    await expect(archiveSnapshot(request)).rejects.toThrow(
      `Another snapshot is being written by process ${process.pid} on ${hostname()}, started 2026-01-01T00:00:00.000Z. If no "ardo version snapshot" is running, delete ${lock} and try again.`
    )
    expect(existsSync(lock)).toBe(true)
  })

  it("keeps a lock without a record, and says when it is safe to delete", async () => {
    const { lock, request } = project()
    mkdirSync(lock, { recursive: true })

    await expect(archiveSnapshot(request)).rejects.toThrow(
      `Another snapshot is being written. If no "ardo version snapshot" is running, delete ${lock} and try again.`
    )
  })

  it("removes the lock when the process is interrupted", async () => {
    const { lock, request } = project()
    const kill = vi.spyOn(process, "kill").mockReturnValue(true)
    const listeners = process.listenerCount("SIGINT")
    try {
      const pending = archiveSnapshot(request)
      await waitFor(() => process.listenerCount("SIGINT") > listeners)
      expect(existsSync(lock)).toBe(true)
      process.emit("SIGINT", "SIGINT")
      expect(existsSync(lock)).toBe(false)
      expect(kill).toHaveBeenCalledWith(process.pid, "SIGINT")
      await Promise.allSettled([pending])
      expect(process.listenerCount("SIGINT")).toBe(listeners)
    } finally {
      kill.mockRestore()
    }
  })

  it("frees the lock when an interrupt deletes its record but cannot remove the folder", async () => {
    const { lock, request, snapshots } = project()
    const kill = vi.spyOn(process, "kill").mockReturnValue(true)
    const listeners = process.listenerCount("SIGINT")
    try {
      const pending = archiveSnapshot(request)
      await waitFor(() => process.listenerCount("SIGINT") > listeners)
      vi.mocked(rmSync).mockImplementation(deleteRecordThenFail)

      expect(() => process.emit("SIGINT", "SIGINT")).not.toThrow()
      expect(kill).toHaveBeenCalledWith(process.pid, "SIGINT")
      expect(existsSync(lock)).toBe(false)
      vi.mocked(rmSync).mockReset()
      await Promise.allSettled([pending])
      expect(process.listenerCount("SIGINT")).toBe(listeners)
      expect(existsSync(path.join(snapshots, "v1.tar.gz"))).toBe(false)
    } finally {
      kill.mockRestore()
    }
    await expect(acquireSnapshotLock(lock)).resolves.toMatch(/^[\da-f-]{36}$/u)
  })

  it("keeps the owner record of a lock an interrupt cannot move aside", async () => {
    const { lock, request } = project()
    const kill = vi.spyOn(process, "kill").mockReturnValue(true)
    const listeners = process.listenerCount("SIGINT")
    try {
      const pending = archiveSnapshot(request)
      await waitFor(() => process.listenerCount("SIGINT") > listeners)
      vi.mocked(renameSync).mockImplementationOnce(() => {
        throw Object.assign(new Error("EPERM: operation not permitted, rename"), { code: "EPERM" })
      })

      expect(() => process.emit("SIGINT", "SIGINT")).not.toThrow()
      expect(kill).toHaveBeenCalledWith(process.pid, "SIGINT")
      await Promise.allSettled([pending])
    } finally {
      kill.mockRestore()
    }
    // The record stays, so the lock is taken over as soon as this process has ended.
    expect(readdirSync(lock)).toStrictEqual(["lock.json"])
    expect(JSON.parse(readFileSync(path.join(lock, "lock.json"), "utf8")).pid).toBe(process.pid)
  })

  it("finishes publishing before an interrupt releases the lock", async () => {
    const { lock, request, snapshots } = project()
    const lockHeldAtKill: boolean[] = []
    const kill = vi.spyOn(process, "kill").mockImplementation(() => {
      lockHeldAtKill.push(existsSync(lock))
      return true
    })
    const listeners = process.listenerCount("SIGINT")
    // The signal arrives after the archive is in place, but before its checksum is.
    vi.mocked(rename).mockImplementationOnce(async (from, to) => {
      renameSync(from, to)
      process.emit("SIGINT", "SIGINT")
    })
    try {
      const archive = await archiveSnapshot(request)

      const metadata = JSON.parse(readFileSync(path.join(snapshots, "snapshots.json"), "utf8"))
      expect(metadata.v1.sha256).toBe(
        createHash("sha256").update(readFileSync(archive)).digest("hex")
      )
      expect(kill).toHaveBeenCalledWith(process.pid, "SIGINT")
      expect(lockHeldAtKill).toStrictEqual([false])
      expect(process.listenerCount("SIGINT")).toBe(listeners)
      expect(readdirSync(snapshots).sort()).toStrictEqual(["snapshots.json", "v1.tar.gz"])
    } finally {
      kill.mockRestore()
    }
  })

  it("keeps the next capture's files from a tar that outlives an interrupt", async () => {
    const { lock, request, snapshots } = project()
    const kill = vi.spyOn(process, "kill").mockReturnValue(true)
    const listeners = process.listenerCount("SIGINT")
    const resumeLateTar = deferred()
    const lateTarDone = deferred()
    const outputs: string[] = []
    tools.creates.push(
      // The interrupted capture's `tar` opens its output only after the next capture's ran.
      async (args) => {
        outputs.push(String(args[1]))
        await resumeLateTar.promise
        writeIfFolderExists(String(args[1]), "late output of the interrupted capture")
        lateTarDone.resolve()
        throw new Error("tar: interrupted")
      },
      async (args, run) => {
        outputs.push(String(args[1]))
        const result = await run()
        resumeLateTar.resolve()
        await lateTarDone.promise
        return result
      }
    )
    try {
      const interruptedCapture = archiveSnapshot(request).catch((error: unknown) => error)
      await waitFor(() => outputs.length === 1)
      process.emit("SIGINT", "SIGINT")
      expect(existsSync(lock)).toBe(false)

      const archive = await archiveSnapshot(request)

      expect(outputs[1]).not.toBe(outputs[0])
      expect(archive).toBe(path.join(snapshots, "v1.tar.gz"))
      const metadata = JSON.parse(readFileSync(path.join(snapshots, "snapshots.json"), "utf8"))
      expect(metadata.v1.sha256).toBe(
        createHash("sha256").update(readFileSync(archive)).digest("hex")
      )
      expect(spawnSync("tar", ["-tzf", archive], { encoding: "utf8" }).stdout).toContain(
        "v1/index.html"
      )
      expect(await interruptedCapture).toMatchObject({ message: "tar: interrupted" })
      expect(process.listenerCount("SIGINT")).toBe(listeners)
      expect(readdirSync(snapshots).sort()).toStrictEqual(["snapshots.json", "v1.tar.gz"])
    } finally {
      kill.mockRestore()
    }
  })

  it("removes the work folder of a stale lock it takes over", async () => {
    const { lock } = project()
    const ended = spawnSync(process.execPath, ["-e", ""]).pid
    const stale = randomUUID()
    leaveLock(lock, ended, stale)
    const staleWork = `${lock}-work-${stale}`
    mkdirSync(staleWork)
    writeFileSync(path.join(staleWork, "snapshot.tar.gz"), "")

    const token = await acquireSnapshotLock(lock)

    expect(existsSync(staleWork)).toBe(false)
    expect(readdirSync(lock)).toStrictEqual(["lock.json"])
    expect(JSON.parse(readFileSync(path.join(lock, "lock.json"), "utf8")).token).toBe(token)
  })

  it("takes over a stale lock while another process briefly holds its record open", async () => {
    const { lock, snapshots } = project()
    const ended = spawnSync(process.execPath, ["-e", ""]).pid
    leaveLock(lock, ended)
    // Windows refuses to rename the lock folder while a reader has `lock.json` open.
    vi.mocked(rename).mockRejectedValueOnce(busy("EPERM")).mockRejectedValueOnce(busy("EBUSY"))

    const token = await acquireSnapshotLock(lock)

    expect(JSON.parse(readFileSync(path.join(lock, "lock.json"), "utf8")).token).toBe(token)
    expect(readdirSync(snapshots)).toStrictEqual([snapshotLockName])
  })

  it("keeps the record of a stale lock it cannot move aside", async () => {
    const { lock } = project()
    const ended = spawnSync(process.execPath, ["-e", ""]).pid
    leaveLock(lock, ended)
    vi.mocked(rename).mockRejectedValue(busy("EPERM"))

    await expect(acquireSnapshotLock(lock)).rejects.toThrow(
      `Another snapshot is being written by process ${ended}`
    )
    expect(readdirSync(lock)).toStrictEqual(["lock.json"])
  })

  it("removes no folder a stale lock's token was not generated for", async () => {
    const { lock, request } = project()
    const ended = spawnSync(process.execPath, ["-e", ""]).pid
    leaveLock(lock, ended, "x/../../client")
    mkdirSync(`${lock}-work-x`)

    await acquireSnapshotLock(lock)

    expect(existsSync(path.join(request.client, "v1/index.html"))).toBe(true)
  })
})

function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

function busy(code: string) {
  return Object.assign(new Error(`${code}: resource busy or locked, rename`), { code })
}

/** Delete the owner record of a lock being removed, then fail on its folder. */
function deleteRecordThenFail(target: nodeFs.PathLike): never {
  const record = path.join(String(target), "lock.json")
  if (existsSync(record)) unlinkSync(record)
  throw Object.assign(new Error(`EPERM: operation not permitted, rmdir '${String(target)}'`), {
    code: "EPERM",
  })
}

function writeIfFolderExists(file: string, content: string) {
  try {
    writeFileSync(file, content)
  } catch {
    // The folder is gone, so a `tar` opening the file there fails.
  }
}

async function waitFor(condition: () => boolean): Promise<void> {
  for (let attempt = 0; attempt < 200 && !condition(); attempt += 1) {
    await new Promise((resolve) => {
      setTimeout(resolve, 5)
    })
  }
}
