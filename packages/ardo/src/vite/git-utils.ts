import { execFileSync, execSync, spawn } from "node:child_process"
import fs from "node:fs"
import path from "node:path"

import type { ResolvedConfig } from "../config/types"

/**
 * Detects the current short git commit hash.
 */
export function detectGitHash(cwd: string): string | undefined {
  return runGitCommand(cwd, "git rev-parse --short HEAD")
}

/** A misspelled `sourceRoot` would silently date every page by the copy; name it instead. */
export function assertSourceRoot({ sourceRoot }: Pick<ResolvedConfig, "sourceRoot">): void {
  if (
    sourceRoot != null &&
    fs.statSync(sourceRoot, { throwIfNoEntry: false })?.isDirectory() !== true
  )
    throw new Error(`[ardo] sourceRoot must name an existing directory: ${sourceRoot}`)
}

/**
 * The directory whose Git history describes `directory`. With `sourceRoot`, a directory inside the
 * project maps to the same relative path under the project that this build's copy mirrors.
 * Without it, or for a directory outside the project, it is `directory` itself.
 */
export function sourceHistoryDirectory(
  directory: string,
  config: Pick<ResolvedConfig, "root" | "sourceRoot"> | undefined
): string {
  if (config?.sourceRoot == null) return directory
  const relative = path.relative(config.root, directory)
  if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative))
    return directory
  return path.join(config.sourceRoot, relative)
}

/** Starts each commit's header in `git log -z` output; no tracked file name starts with it. */
const COMMIT_MARKER = "\u0001"

let warnedHistoryFailure = false

/** `git log` arguments that list each commit's time and the files it changed, unquoted. */
const HISTORY_ARGS = ["log", "-z", `--format=${COMMIT_MARKER}%ct`, "--name-only", "--relative"]

/**
 * Read commit dates only for tracked files that exist, keyed by their path relative to
 * `directory`. Callers decide what to show when a file has no history.
 */
export function getGitFileTimestamps(directory: string): Map<string, number> {
  const timestamps = new Map<string, number>()
  try {
    const tracked = trackedFiles(directory, readGit(directory, ["ls-files", "-z", "--", "."]))
    // With -z, names arrive unquoted, so tabs, quotes, and non-ASCII names match `tracked`.
    const history = readGit(directory, [...HISTORY_ARGS, "--", "."])
    const read = createHistoryReader(tracked, timestamps)
    for (const token of history.split("\0")) read(token)
  } catch (error) {
    if (hasCommits(directory)) warnHistoryFailure(directory, error)
  }
  return timestamps
}

/**
 * Histories read in this process, by directory and HEAD commit. A build, and a dev server until
 * the next commit, reads each history once however often routes and outputs need it.
 */
const histories = new Map<string, Promise<Map<string, number> | undefined>>()

const CHECK_IGNORE_ARGS = ["check-ignore", "-z", "--stdin"]

/** Git ignores paths independent of whether they exist, including generated files in a staged copy. */
export function getGitIgnoredFiles(directory: string, files: readonly string[]): Set<string> {
  if (files.length === 0) return new Set()
  try {
    return ignoredFiles(readGit(directory, CHECK_IGNORE_ARGS, ignoreInput(files)))
  } catch {
    // Exit 1 means none are ignored. A project outside a work tree has no ignore rules.
    return new Set()
  }
}

export async function readGitIgnoredFiles(
  directory: string,
  files: readonly string[]
): Promise<Set<string>> {
  if (files.length === 0) return new Set()
  try {
    return ignoredFiles(await runGit(directory, CHECK_IGNORE_ARGS, { input: ignoreInput(files) }))
  } catch {
    return new Set()
  }
}

function ignoreInput(files: readonly string[]): string {
  return `${files.join("\0")}\0`
}

function ignoredFiles(output: string): Set<string> {
  return new Set(output.split("\0").filter(Boolean))
}

/**
 * The dates of `getGitFileTimestamps`, read without blocking the event loop. Git stops once
 * every tracked file has its date, and the result is kept until HEAD moves.
 */
export async function readGitFileTimestamps(directory: string): Promise<Map<string, number>> {
  const dates = await readGitFileHistory(directory)
  // Files deleted since the history was read use file times, as on a fresh read.
  return new Map([...dates].filter(([file]) => fs.existsSync(path.join(directory, file))))
}

/**
 * The dates of `readGitFileTimestamps`, including files deleted since the history was read, for
 * a caller that checks only the files it looks up. The map is shared until HEAD moves.
 */
export async function readGitFileHistory(directory: string): Promise<ReadonlyMap<string, number>> {
  // Source archives and fresh projects have no Git history; use file times.
  let head: string
  try {
    head = await runGit(directory, ["rev-parse", "--verify", "--quiet", "HEAD"])
  } catch {
    return new Map()
  }
  const key = `${directory}\0${head.trim()}`
  let history = histories.get(key)
  if (history == null) {
    history = readHistory(directory)
    histories.set(key, history)
    // A failed read is tried again by the next caller, as the synchronous reader does.
    void history.then((read) => {
      if (read == null) histories.delete(key)
    })
  }
  return (await history) ?? new Map<string, number>()
}

/** The dates, or undefined when Git failed partway; the synchronous reader also drops them. */
async function readHistory(directory: string): Promise<Map<string, number> | undefined> {
  const timestamps = new Map<string, number>()
  try {
    const tracked = trackedFiles(directory, await runGit(directory, ["ls-files", "-z", "--", "."]))
    const read = createHistoryReader(tracked, timestamps)
    await runGit(directory, [...HISTORY_ARGS, "--", "."], {
      onToken(token) {
        read(token)
        return timestamps.size === tracked.size
      },
    })
  } catch (error) {
    warnHistoryFailure(directory, error)
    return undefined
  }
  return timestamps
}

function trackedFiles(directory: string, files: string): Set<string> {
  return new Set(
    files
      .split("\0")
      // A staged copy can still have a file that the source deleted without a commit.
      .filter((file) => file !== "" && fs.existsSync(path.join(directory, file)))
  )
}

/** Reads `git log -z` tokens in order, dating each tracked file by its latest commit. */
function createHistoryReader(
  tracked: ReadonlySet<string>,
  timestamps: Map<string, number>
): (token: string) => void {
  let timestamp: number | undefined
  let afterHeader = false
  return (token) => {
    // Git separates a commit header from its first file name with a newline.
    const field: string = afterHeader && token.startsWith("\n") ? token.slice(1) : token
    afterHeader = field.startsWith(COMMIT_MARKER)
    if (afterHeader) timestamp = Number(field.slice(COMMIT_MARKER.length)) * 1000
    else if (tracked.has(field) && timestamp != null && !timestamps.has(field))
      timestamps.set(field, timestamp)
  }
}

/** A repository whose history cannot be read would date every page by its checkout; say so. */
function warnHistoryFailure(directory: string, error: unknown): void {
  if (warnedHistoryFailure) return
  warnedHistoryFailure = true
  console.warn(
    `[ardo] Could not read the Git history of ${directory}; page dates use file times instead. ${formatGitError(error)}`
  )
}

/**
 * Run Git without blocking. With `onToken`, stdout is read as NUL-separated tokens, and Git is
 * stopped once `onToken` returns true; otherwise the whole stdout is the result. A stopped Git
 * settles once it has exited, so no process outlives the call in the directory.
 */
function runGit(
  directory: string,
  args: string[],
  { onToken, input }: { onToken?: (token: string) => boolean; input?: string } = {}
): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn("git", args, { cwd: directory, stdio: ["pipe", "pipe", "pipe"] })
    child.stdin.on("error", reject)
    child.stdin.end(input)
    let output = ""
    let stderr = ""
    let done = false
    let stopped = false
    child.stdout.setEncoding("utf8")
    child.stderr.setEncoding("utf8")
    child.stdout.on("data", (chunk: string) => {
      if (done || stopped) return
      output += chunk
      if (onToken == null) return
      const tokens = output.split("\0")
      output = tokens.pop() ?? ""
      if (tokens.some((token) => onToken(token))) {
        stopped = true
        child.kill()
      }
    })
    child.stderr.on("data", (chunk: string) => {
      stderr += chunk
    })
    child.on("error", reject)
    child.on("close", (code) => {
      if (done) return
      done = true
      if (stopped) {
        resolve("")
        return
      }
      if (code !== 0) {
        reject(Object.assign(new Error(`git ${args[0]} exited with ${code}`), { stderr }))
        return
      }
      if (onToken != null) onToken(output)
      resolve(onToken == null ? output : "")
    })
  })
}

function readGit(directory: string, args: string[], input?: string): string {
  return execFileSync("git", args, {
    cwd: directory,
    encoding: "utf8",
    input,
    stdio: [input == null ? "ignore" : "pipe", "pipe", "pipe"],
    // A long history can exceed any fixed limit, and a cut-off log would lose every date.
    maxBuffer: Number.POSITIVE_INFINITY,
  })
}

function hasCommits(directory: string): boolean {
  try {
    readGit(directory, ["rev-parse", "--verify", "--quiet", "HEAD"])
    return true
  } catch {
    return false
  }
}

function formatGitError(error: unknown): string {
  const stderr =
    typeof error === "object" && error != null && "stderr" in error ? String(error.stderr) : ""
  return stderr.trim() || (error instanceof Error ? error.message : String(error))
}

function runGitCommand(cwd: string, command: string): string | undefined {
  try {
    const commandResult = execSync(command, {
      cwd,
      encoding: "utf8",
      stdio: ["pipe", "pipe", "pipe"],
    }).trim()

    return commandResult === "" ? undefined : commandResult
  } catch {
    return undefined
  }
}
