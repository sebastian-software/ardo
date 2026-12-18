import { existsSync, lstatSync, readFileSync, statSync } from "node:fs"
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
  readGitFileHistory,
  readGitFileTimestamps,
  readGitIgnoredFiles,
  sourceHistoryDirectory,
} from "./git-utils"
import { isPathInsideDirectory, normalizePath } from "./path-utils"

type RouteSource = NonNullable<ArdoPage["source"]>

/**
 * What a dev server keeps between route table rebuilds, so a rebuild after a save reads only
 * what changed. Its watcher forgets the files it reports; entries of routes that are gone are
 * pruned on the next rebuild. Paths are normalized, with forward slashes on every platform.
 */
export type RouteSourceCache = {
  /** The route files of the latest rebuild. */
  routes: Set<string>
  /** What a rebuild read about each route file. */
  files: Map<string, RouteFileFacts>
  /** Whether each file that Git dates still exists. */
  exists: Map<string, boolean>
  /**
   * Whether Git ignores each route file, by ignore directory and path. Forgetting replaces the
   * map, so a Git check still running for the old rules writes into the map it started with.
   */
  ignored: Map<string, boolean>
}

type RouteFileFacts = {
  /** A link's target changes without the watcher reporting the route; nothing is kept. */
  link?: true
  /** The `sourceFile` frontmatter value of a Markdown route. */
  declaration?: { value: unknown }
  /** The file time that dates a route without Git history. */
  modified?: number
}

export function createRouteSourceCache(): RouteSourceCache {
  return { routes: new Set(), files: new Map(), exists: new Map(), ignored: new Map() }
}

/** Forget what the cache knows about a file the dev server's watcher reported. */
export function forgetRouteSourceFile(cache: RouteSourceCache, file: string): void {
  const key = normalizePath(file)
  cache.files.delete(key)
  cache.exists.delete(key)
  if (path.posix.basename(key) === ".gitignore") cache.ignored = new Map()
}

/** Forget the files a generator rewrote without the watcher reporting them. */
export function forgetRouteSourceFiles(
  cache: RouteSourceCache,
  isAffected: (file: string) => boolean
): void {
  for (const file of cache.files.keys()) if (isAffected(file)) cache.files.delete(file)
  for (const file of cache.exists.keys()) if (isAffected(file)) cache.exists.delete(file)
}

type RouteSourcesInput = {
  root: string
  routesDir: string
  config?: ResolvedConfig
  routes: ReadonlyArray<Pick<RouteInfo, "filePath">>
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
  const { cache } = input
  const sources = createRouteSourcePlan(input)
  const { directory, files } = sources.ignored
  const [histories, ignored] = await Promise.all([
    readSourceHistories(sources.directories, cache != null),
    readIgnoredFiles(directory, files, cache?.ignored),
  ])
  return sources.resolve(histories, ignored)
}

/** Ask Git only about the files whose ignore status is not known yet. */
async function readIgnoredFiles(
  directory: string,
  files: readonly string[],
  known: Map<string, boolean> | undefined
): Promise<ReadonlySet<string>> {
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
async function readSourceHistories(directories: readonly string[], withDeletedFiles: boolean) {
  const batchSize = 8
  const histories = new Map<string, ReadonlyMap<string, number>>()
  for (let index = 0; index < directories.length; index += batchSize) {
    await Promise.all(
      directories.slice(index, index + batchSize).map(async (directory) => {
        const history = withDeletedFiles
          ? await readGitFileHistory(directory)
          : await readGitFileTimestamps(directory)
        histories.set(directory, history)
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
  if (cache != null) keepCurrentRoutes(cache, routes)
  const records = routes.map(({ filePath }) => {
    const facts = routeFacts(cache, filePath)
    const declaredFile = declaredSourceFile(root, filePath, facts)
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
      facts,
      authoredFile,
      directory,
      historyFile,
      historyPath: normalizePath(path.relative(directory, historyFile)),
      ignorePath: normalizePath(path.relative(ignoreDirectory, historyFile)),
      relativePath: normalizePath(path.relative(routesDir, filePath)),
      sourcePath: normalizePath(path.relative(root, sourceFile)),
    }
  })
  if (cache != null) {
    const dated = new Set(records.map(({ historyFile }) => normalizePath(historyFile)))
    for (const file of cache.exists.keys()) if (!dated.has(file)) cache.exists.delete(file)
  }
  type SourceRecord = (typeof records)[number]
  /** The commit date of a record's file. With a cache, the history also lists deleted files. */
  const committed = (
    histories: ReadonlyMap<string, ReadonlyMap<string, number>>,
    { directory, historyFile, historyPath }: SourceRecord
  ) => {
    const date = histories.get(directory)?.get(historyPath)
    return date != null && (cache == null || fileExists(cache, historyFile)) ? date : undefined
  }
  return {
    directories: [...new Set(records.map(({ directory }) => directory))],
    ignored: {
      directory: ignoreDirectory,
      files: records
        .filter(({ authoredFile }) => authoredFile == null)
        .map(({ ignorePath }) => ignorePath),
    },
    resolve(
      histories: ReadonlyMap<string, ReadonlyMap<string, number>>,
      ignored: ReadonlySet<string>
    ) {
      return new Map(
        records.map((record) => {
          const { filePath, facts, authoredFile, ignorePath, relativePath, sourcePath } = record
          const lastUpdated =
            authoredFile == null && ignored.has(ignorePath)
              ? undefined
              : (committed(histories, record) ??
                (authoredFile == null
                  ? (facts.modified ??= statSync(filePath).mtimeMs)
                  : undefined))
          return [filePath, { relativePath, lastUpdated, sourcePath }]
        })
      )
    },
  }
}

/** Whether a file still exists, checked once until the watcher reports it. */
function fileExists(cache: RouteSourceCache, file: string): boolean {
  const key = normalizePath(file)
  let exists = cache.exists.get(key)
  if (exists == null) {
    exists = existsSync(file)
    cache.exists.set(key, exists)
  }
  return exists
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
  facts: RouteFileFacts
): string | undefined {
  if (!isMarkdownFile(filePath)) return
  facts.declaration ??= { value: readSourceFileField(filePath) }
  const sourceFile = facts.declaration.value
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

/** What the cache knows about a route file; without a cache, or for a link, a fresh record. */
function routeFacts(cache: RouteSourceCache | undefined, filePath: string): RouteFileFacts {
  if (cache == null) return {}
  const key = normalizePath(filePath)
  let facts = cache.files.get(key)
  if (facts == null) {
    facts = lstatSync(filePath).isSymbolicLink() ? { link: true } : {}
    cache.files.set(key, facts)
  }
  return facts.link === true ? {} : facts
}

function keepCurrentRoutes(cache: RouteSourceCache, routes: RouteSourcesInput["routes"]) {
  cache.routes = new Set(routes.map(({ filePath }) => normalizePath(filePath)))
  for (const file of cache.files.keys()) if (!cache.routes.has(file)) cache.files.delete(file)
}
