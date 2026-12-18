import { spawnSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { hostname, tmpdir } from "node:os"
import path from "node:path"
import type * as nodeFs from "node:fs"
import { afterEach, describe, expect, it, vi } from "vitest"

import { acquireSnapshotLock, archiveSnapshot, snapshotLockName } from "./snapshot-archive"

vi.mock("node:fs", async (importOriginal) => {
  const actual = await importOriginal<typeof nodeFs>()
  return { ...actual, rmSync: vi.fn(actual.rmSync) }
})

let directory: string | undefined
afterEach(() => {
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

  it("releases the lock when a write lands in it during an interrupt", async () => {
    const { lock, request } = project()
    const kill = vi.spyOn(process, "kill").mockReturnValue(true)
    const listeners = process.listenerCount("SIGINT")
    try {
      const pending = archiveSnapshot(request)
      await waitFor(() => process.listenerCount("SIGINT") > listeners)
      // A write still in flight creates a file after the folder was listed, so it is not empty.
      vi.mocked(rmSync).mockImplementationOnce((target) => {
        writeFileSync(path.join(String(target), "snapshot.tar.gz"), "")
        throw Object.assign(new Error(`ENOTEMPTY: directory not empty, rm '${String(target)}'`), {
          code: "ENOTEMPTY",
        })
      })

      expect(() => process.emit("SIGINT", "SIGINT")).not.toThrow()
      expect(existsSync(lock)).toBe(false)
      expect(kill).toHaveBeenCalledWith(process.pid, "SIGINT")
      await Promise.allSettled([pending])
      expect(process.listenerCount("SIGINT")).toBe(listeners)
      await expect(acquireSnapshotLock(lock)).resolves.toBeUndefined()
    } finally {
      kill.mockRestore()
    }
  })
})

async function waitFor(condition: () => boolean): Promise<void> {
  for (let attempt = 0; attempt < 200 && !condition(); attempt += 1) {
    await new Promise((resolve) => {
      setTimeout(resolve, 5)
    })
  }
}
