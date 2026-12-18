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

/**
 * What a dev server keeps between route table rebuilds, so a rebuild after a save reads only
 * what changed. Its watcher drops the entries a change affects; entries of routes that are gone
 * are pruned on the next rebuild.
 */
export type RouteSourceCache = {
  /** The `sourceFile` frontmatter value of each Markdown route, by normalized file path. */
  declarations: Map<string, unknown>
  /** Whether Git ignores each route file, by ignore directory and path. */
  ignored: Map<string, boolean>
}

export function createRouteSourceCache(): RouteSourceCache {
  return { declarations: new Map(), ignored: new Map() }
}

type RouteSourcesInput = {
  root: string
  routesDir: string
  config?: ResolvedConfig
  routes: readonly RouteInfo[]
  contentRoutes?: ContentRouteLookup
  /** What an earlier rebuild read. Without it, every route is read again. */
  cache?: RouteSourceCache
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
    readIgnoredFiles(directory, files, input.cache?.ignored),
  ])
  return sources.resolve(histories, ignored)
}

/** Ask Git only about the files whose ignore status is not known yet. */
async function readIgnoredFiles(
  directory: string,
  files: readonly string[],
  known: Map<string, boolean> | undefined
): Promise<Set<string>> {
  if (known == null) return readGitIgnoredFiles(directory, files)
  const key = (file: string) => `${directory}\0${file}`
  const current = new Set(files.map((file) => key(file)))
  for (const file of known.keys()) if (!current.has(file)) known.delete(file)
  const unknown = files.filter((file) => !known.has(key(file)))
  const ignored = await readGitIgnoredFiles(directory, unknown)
  for (const file of unknown) known.set(key(file), ignored.has(file))
  return new Set(files.filter((file) => known.get(key(file)) === true))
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
  cache,
}: RouteSourcesInput) {
  const historyRoutesDir = sourceHistoryDirectory(routesDir, config)
  const historyRoot = config?.sourceRoot ?? root
  // In a staged build the original may lack the entire routes directory. Use the
  // original project root in that case, so ignore rules still apply to missing files.
  const ignoreDirectory =
    statSync(historyRoutesDir, { throwIfNoEntry: false })?.isDirectory() === true
      ? historyRoutesDir
      : historyRoot
  const declarations = cache?.declarations
  if (declarations != null) pruneDeclarations(declarations, routes)
  const records = routes.map(({ filePath }) => {
    const declaredFile = declaredSourceFile(root, filePath, declarations)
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

function declaredSourceFile(
  root: string,
  filePath: string,
  declarations: Map<string, unknown> | undefined
): string | undefined {
  if (!isMarkdownFile(filePath)) return
  const key = normalizePath(filePath)
  const sourceFile =
    declarations?.has(key) === true ? declarations.get(key) : readSourceFileField(filePath)
  declarations?.set(key, sourceFile)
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

function readSourceFileField(filePath: string): unknown {
  const source = readFileSync(filePath, "utf8")
  try {
    return readMarkdownFrontmatter(source).data.sourceFile
  } catch {
    // The route table covers every page, so a frontmatter error here would fail them all. The
    // page itself reports the error, with its file and line, when it is compiled.
    return undefined
  }
}

function pruneDeclarations(declarations: Map<string, unknown>, routes: readonly RouteInfo[]) {
  const current = new Set(routes.map(({ filePath }) => normalizePath(filePath)))
  for (const file of declarations.keys()) if (!current.has(file)) declarations.delete(file)
}
