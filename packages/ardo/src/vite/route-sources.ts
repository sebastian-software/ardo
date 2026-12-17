import { readFileSync, statSync } from "node:fs"
import path from "node:path"

import type { ResolvedConfig } from "../config/types"
import type { ArdoPage } from "../runtime/page-context"
import type { ContentRouteLookup } from "./content-sources"
import type { RouteInfo } from "./routes-core"

import { readMarkdownFrontmatter } from "../markdown/frontmatter"
import { isMarkdownFile } from "../shared/url"
import {
  getGitFileTimestamps,
  getGitIgnoredFiles,
  readGitFileTimestamps,
  readGitIgnoredFiles,
  sourceHistoryDirectory,
} from "./git-utils"
import { isPathInsideDirectory, normalizePath } from "./path-utils"

type RouteSource = NonNullable<ArdoPage["source"]>

type RouteSourcesInput = {
  root: string
  routesDir: string
  config?: ResolvedConfig
  routes: readonly RouteInfo[]
  contentRoutes?: ContentRouteLookup
}

export function getRouteSources(input: RouteSourcesInput): Map<string, RouteSource> {
  const sources = createRouteSourcePlan(input)
  const { directory, files } = sources.ignored
  return sources.resolve(
    new Map(sources.directories.map((dir) => [dir, getGitFileTimestamps(dir)])),
    getGitIgnoredFiles(directory, files)
  )
}

export async function readRouteSources(
  input: RouteSourcesInput
): Promise<Map<string, RouteSource>> {
  const sources = createRouteSourcePlan(input)
  const { directory, files } = sources.ignored
  const [histories, ignored] = await Promise.all([
    readSourceHistories(sources.directories),
    readGitIgnoredFiles(directory, files),
  ])
  return sources.resolve(histories, ignored)
}

/** A site may map many source folders. Keep Git's child process count bounded. */
async function readSourceHistories(directories: readonly string[]) {
  const batchSize = 8
  const histories = new Map<string, Map<string, number>>()
  for (let index = 0; index < directories.length; index += batchSize) {
    await Promise.all(
      directories.slice(index, index + batchSize).map(async (directory) => {
        histories.set(directory, await readGitFileTimestamps(directory))
      })
    )
  }
  return histories
}

function createRouteSourcePlan({
  root,
  routesDir,
  config,
  routes,
  contentRoutes,
}: RouteSourcesInput) {
  const historyRoutesDir = sourceHistoryDirectory(routesDir, config)
  const historyRoot = config?.sourceRoot ?? root
  // In a staged build the original may lack the entire routes directory. Use the
  // original project root in that case, so ignore rules still apply to missing files.
  const ignoreDirectory =
    statSync(historyRoutesDir, { throwIfNoEntry: false })?.isDirectory() === true
      ? historyRoutesDir
      : historyRoot
  const records = routes.map(({ filePath }) => {
    const declaredFile = declaredSourceFile(root, filePath)
    const authoredFile = declaredFile ?? contentRoutes?.authoredFile(filePath)
    const sourceFile = authoredFile ?? filePath
    const historyFile = sourceHistoryDirectory(sourceFile, config)
    const directory = sourceHistoryBase({
      declaredFile,
      authoredFile,
      historyFile,
      historyRoot,
      historyRoutesDir,
    })
    return {
      filePath,
      authoredFile,
      directory,
      historyPath: normalizePath(path.relative(directory, historyFile)),
      ignorePath: normalizePath(path.relative(ignoreDirectory, historyFile)),
      relativePath: normalizePath(path.relative(routesDir, filePath)),
      sourcePath: normalizePath(path.relative(root, sourceFile)),
    }
  })
  return {
    directories: [...new Set(records.map(({ directory }) => directory))],
    ignored: {
      directory: ignoreDirectory,
      files: records
        .filter(({ authoredFile }) => authoredFile == null)
        .map(({ ignorePath }) => ignorePath),
    },
    resolve(histories: Map<string, Map<string, number>>, ignored: Set<string>) {
      return new Map(
        records.map(
          ({
            filePath,
            authoredFile,
            directory,
            historyPath,
            ignorePath,
            relativePath,
            sourcePath,
          }) => {
            const lastUpdated =
              authoredFile == null && ignored.has(ignorePath)
                ? undefined
                : (histories.get(directory)?.get(historyPath) ??
                  (authoredFile == null ? statSync(filePath).mtimeMs : undefined))
            return [filePath, { relativePath, lastUpdated, sourcePath }]
          }
        )
      )
    },
  }
}

function sourceHistoryBase(input: {
  declaredFile?: string
  authoredFile?: string
  historyFile: string
  historyRoot: string
  historyRoutesDir: string
}): string {
  if (input.declaredFile != null) return input.historyRoot
  if (input.authoredFile != null) return path.dirname(input.historyFile)
  return input.historyRoutesDir
}

function declaredSourceFile(root: string, filePath: string): string | undefined {
  if (!isMarkdownFile(filePath)) return
  const sourceFile = readSourceFileField(filePath)
  if (
    typeof sourceFile !== "string" ||
    sourceFile === "" ||
    sourceFile.includes("\0") ||
    path.win32.isAbsolute(sourceFile) ||
    /^[a-z]:/iu.test(sourceFile)
  )
    return
  const resolved = path.resolve(root, normalizePath(sourceFile))
  if (isPathInsideDirectory(resolved, root) && resolved !== root) return resolved
}

/**
 * The `sourceFile` field of each Markdown route, by file path. The dev server rebuilds the route
 * table after every route file save, so reading only the files that changed since the last
 * rebuild keeps that cost from growing with the number of pages.
 */
const sourceFileFields = new Map<string, { stamp: string; sourceFile: unknown }>()

function readSourceFileField(filePath: string): unknown {
  const stats = statSync(filePath, { bigint: true })
  const stamp = `${stats.ino}:${stats.size}:${stats.mtimeNs}:${stats.ctimeNs}`
  const cached = sourceFileFields.get(filePath)
  if (cached?.stamp === stamp) return cached.sourceFile
  // Stat before reading: a write in between changes the stamp, so the next rebuild reads again.
  const source = readFileSync(filePath, "utf8")
  let sourceFile: unknown
  try {
    sourceFile = readMarkdownFrontmatter(source).data.sourceFile
  } catch {
    // The route table covers every page, so a frontmatter error here would fail them all. The
    // page itself reports the error, with its file and line, when it is compiled.
    sourceFile = undefined
  }
  sourceFileFields.set(filePath, { stamp, sourceFile })
  return sourceFile
}
