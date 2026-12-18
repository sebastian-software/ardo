import { spawnSync } from "node:child_process"
import type * as nodeChildProcess from "node:child_process"
import { createHash } from "node:crypto"
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import type * as nodeFs from "node:fs"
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
  return { ...actual, rmSync: vi.fn(actual.rmSync) }
})

let directory: string | undefined
afterEach(() => {
  tools.creates.length = 0
  vi.mocked(rmSync).mockReset()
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

function leaveLock(lock: string, pid: number) {
  mkdirSync(lock, { recursive: true })
  writeFileSync(
    path.join(lock, "lock.json"),
    JSON.stringify({
      pid,
      hostname: hostname(),
      startedAt: "2026-01-01T00:00:00.000Z",
      token: `lock-${pid}`,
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

  it("never throws while releasing an interrupted capture", async () => {
    const { lock, request, snapshots } = project()
    const kill = vi.spyOn(process, "kill").mockReturnValue(true)
    const listeners = process.listenerCount("SIGINT")
    try {
      const pending = archiveSnapshot(request)
      await waitFor(() => process.listenerCount("SIGINT") > listeners)
      // A `tar` that is still running keeps adding files, so its folder never becomes empty.
      vi.mocked(rmSync).mockImplementation((target) => {
        throw Object.assign(new Error(`ENOTEMPTY: directory not empty, rm '${String(target)}'`), {
          code: "ENOTEMPTY",
        })
      })

      expect(() => process.emit("SIGINT", "SIGINT")).not.toThrow()
      expect(kill).toHaveBeenCalledWith(process.pid, "SIGINT")
      vi.mocked(rmSync).mockReset()
      await Promise.allSettled([pending])
      expect(process.listenerCount("SIGINT")).toBe(listeners)
      expect(existsSync(path.join(snapshots, "v1.tar.gz"))).toBe(false)
    } finally {
      kill.mockRestore()
    }
    // The lock kept its owner record, so it is taken over as soon as its process has ended.
    expect(readdirSync(lock)).toStrictEqual(["lock.json"])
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
    leaveLock(lock, ended)
    const staleWork = `${lock}-work-lock-${ended}`
    mkdirSync(staleWork)
    writeFileSync(path.join(staleWork, "snapshot.tar.gz"), "")

    const token = await acquireSnapshotLock(lock)

    expect(existsSync(staleWork)).toBe(false)
    expect(readdirSync(lock)).toStrictEqual(["lock.json"])
    expect(JSON.parse(readFileSync(path.join(lock, "lock.json"), "utf8")).token).toBe(token)
  })
})

function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((done) => {
    resolve = done
  })
  return { promise, resolve }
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
