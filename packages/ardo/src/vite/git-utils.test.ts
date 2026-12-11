import * as childProcess from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { getGitFileTimestamps, readGitFileTimestamps } from "./git-utils"

const { spawn } = vi.hoisted(() => ({ spawn: vi.fn<typeof childProcess.spawn>() }))

vi.mock("node:child_process", async (importOriginal) => {
  const actual = await importOriginal<typeof childProcess>()
  spawn.mockImplementation(actual.spawn)
  return { ...actual, spawn }
})

const { execFileSync } = childProcess

let directory: string

// An empty global config keeps the user's settings out. Git for Windows cannot open
// os.devNull as a config file, so this is a real file.
const globalConfigDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "ardo-git-config-"))
const globalConfig = path.join(globalConfigDirectory, "gitconfig")
fs.writeFileSync(globalConfig, "")

// Windows file names cannot hold a tab, a double quote, or a backslash.
const posixOnlyNames =
  process.platform === "win32" ? [] : ["tab\there.md", 'quote"d.md', "back\\slash.md"]

const gitEnv = {
  ...process.env,
  GIT_AUTHOR_EMAIL: "test@example.com",
  GIT_AUTHOR_NAME: "Test",
  GIT_COMMITTER_EMAIL: "test@example.com",
  GIT_COMMITTER_NAME: "Test",
  GIT_CONFIG_GLOBAL: globalConfig,
  GIT_CONFIG_NOSYSTEM: "1",
}

function git(...args: string[]): string {
  return execFileSync("git", args, { cwd: directory, encoding: "utf8", env: gitEnv })
}

function commit(files: Record<string, string>, seconds: number): void {
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(directory, name)), { recursive: true })
    fs.writeFileSync(path.join(directory, name), content)
  }
  git("add", "-A")
  execFileSync("git", ["commit", "-q", "-m", `commit ${seconds}`], {
    cwd: directory,
    env: { ...gitEnv, GIT_AUTHOR_DATE: `@${seconds}`, GIT_COMMITTER_DATE: `@${seconds}` },
  })
}

beforeEach(() => {
  directory = fs.mkdtempSync(path.join(os.tmpdir(), "ardo-git-utils-"))
})

afterAll(() => {
  fs.rmSync(globalConfigDirectory, { force: true, recursive: true })
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  // Windows keeps the directory busy briefly after the reader stops a git process early.
  fs.rmSync(directory, { force: true, recursive: true, maxRetries: 5, retryDelay: 100 })
})

describe("getGitFileTimestamps", () => {
  it("dates files whose names Git would quote by their last commit", () => {
    git("init", "-q")
    commit(
      Object.fromEntries(
        ["a b.md", "über.md", ...posixOnlyNames, "guide/start.md"].map((name) => [name, name])
      ),
      1_700_000_000
    )
    commit({ "a b.md": "changed", "guide/start.md": "changed" }, 1_800_000_000)

    expect(Object.fromEntries(getGitFileTimestamps(directory))).toStrictEqual({
      "a b.md": 1_800_000_000_000,
      "guide/start.md": 1_800_000_000_000,
      "über.md": 1_700_000_000_000,
      ...Object.fromEntries(posixOnlyNames.map((name) => [name, 1_700_000_000_000])),
    })
    expect(Object.fromEntries(getGitFileTimestamps(path.join(directory, "guide")))).toStrictEqual({
      "start.md": 1_800_000_000_000,
    })
  })

  it("stays silent outside a repository and in one without commits", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {
      // Asserted below.
    })
    vi.stubEnv("GIT_CEILING_DIRECTORIES", path.dirname(directory))
    expect(getGitFileTimestamps(directory).size).toBe(0)
    git("init", "-q")
    fs.writeFileSync(path.join(directory, "page.md"), "page")
    git("add", "-A")
    expect(getGitFileTimestamps(directory).size).toBe(0)
    expect(warn).not.toHaveBeenCalled()
  })

  it("warns once when the history of a repository cannot be read", () => {
    git("init", "-q")
    commit({ "page.md": "page" }, 1_700_000_000)
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {
      // Asserted below.
    })
    // An invalid log date format makes `git log` fail while the repository stays valid.
    vi.stubEnv("GIT_CONFIG_COUNT", "1")
    vi.stubEnv("GIT_CONFIG_KEY_0", "log.date")
    vi.stubEnv("GIT_CONFIG_VALUE_0", "not-a-format")

    expect(getGitFileTimestamps(directory).size).toBe(0)
    expect(getGitFileTimestamps(directory).size).toBe(0)
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn.mock.calls[0]?.[0]).toContain("[ardo]")
  })
})

/** How often `git log` ran through the asynchronous reader. */
function logCalls(): number {
  return spawn.mock.calls.filter(([, args]) => args?.[0] === "log").length
}

describe("readGitFileTimestamps", () => {
  it("reads the same dates as the synchronous reader once per HEAD", async () => {
    git("init", "-q")
    commit({ "a b.md": "a", "über.md": "b", "guide/start.md": "c" }, 1_700_000_000)
    commit({ "a b.md": "changed" }, 1_800_000_000)
    spawn.mockClear()

    const dates = await readGitFileTimestamps(directory)
    expect(dates).toStrictEqual(getGitFileTimestamps(directory))
    expect(await readGitFileTimestamps(directory)).toStrictEqual(dates)
    expect(logCalls()).toBe(1)

    fs.rmSync(path.join(directory, "über.md"))
    const afterDelete = await readGitFileTimestamps(directory)
    expect(afterDelete.has("über.md")).toBe(false)
    expect(logCalls()).toBe(1)

    commit({ "guide/start.md": "changed" }, 1_900_000_000)
    const afterCommit = await readGitFileTimestamps(directory)
    expect(afterCommit.get("guide/start.md")).toBe(1_900_000_000_000)
    expect(logCalls()).toBe(2)
  })

  it("stays silent outside a repository", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {
      // Asserted below.
    })
    vi.stubEnv("GIT_CEILING_DIRECTORIES", path.dirname(directory))
    const dates = await readGitFileTimestamps(directory)
    expect(dates.size).toBe(0)
    expect(warn).not.toHaveBeenCalled()
  })
})
