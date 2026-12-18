import type { ImageSession } from "./image-session"
import fs from "node:fs/promises"
import path from "node:path"
import type { ResolvedConfig } from "../config/types"
import type { Publication, PublicationConfig } from "../publication/types"
import { preparePublication, type PreparedPublication } from "./publication"
import { validateTagLocales } from "./publication-tags"
import type { PublicationPostBinding, PublicationRoute } from "./publication-routes"
import { normalizePath } from "./path-utils"
import {
  collectInvalidAuthorUrls,
  warnInvalidAuthorUrls,
  type InvalidAuthorUrl,
} from "./publication-options"

export const PUBLICATION_ID = "virtual:ardo/publication"
export const RESOLVED_PUBLICATION_ID = `\0${PUBLICATION_ID}`
const MARKER = ".ardo-publication"
export type PublicationBuilder = {
  options: PublicationConfig
  site: {
    resolvedConfig?: ResolvedConfig
    routesDir: string
    publicDir?: string
    imageSession?: ImageSession
    command?: "build" | "serve"
    /** Set by the routes plugin of a dev server: forget what it read from rewritten routes. */
    forgetRouteSources?: (isAffected: (file: string) => boolean) => void
  }
  prepared: PreparedPublication[]
  publications: Record<string, Publication>
  sources: Map<string, string>
  /** Generated post routes by normalized file path, with the modules they mount. */
  posts: Map<string, PublicationPostBinding>
  /** Generated index and tag archive routes by normalized file path, dated by their newest post. */
  listingDates?: Map<string, string>
  queue: Promise<void>
  /** Author profiles whose `url` structured data leaves out, from the last refresh. */
  invalidAuthorUrls?: InvalidAuthorUrl[]
  /** The invalid author URLs already reported, so each distinct one warns once. */
  warnedAuthorUrls?: Set<string>
}

export async function refreshPublication(builder: PublicationBuilder): Promise<void> {
  const config = builder.site.resolvedConfig
  if (config == null) throw new Error("[ardo] Publication configuration was not resolved.")
  const locales =
    config.i18n === false ? [undefined] : config.i18n.locales.map((locale) => locale.id)
  const prepared = await prepareAll(builder, { config, locales })
  if (builder.options.tags === true)
    validateTagLocales(prepared.map((entry, index) => ({ locale: locales[index], entry })))
  const directories = locales.map((locale) =>
    path.resolve(builder.site.routesDir, locale ?? "", builder.options.to ?? "news")
  )
  await validateDirectories(directories, path.resolve(config.root, builder.options.from))
  const { sources, posts, listingDates } = await writeRoutes(directories, prepared)
  builder.prepared = prepared
  builder.sources = sources
  builder.posts = posts
  builder.listingDates = listingDates
  builder.publications = Object.fromEntries(
    prepared.map((entry, index) => [locales[index] ?? "default", entry.publication])
  )
  builder.invalidAuthorUrls = collectInvalidAuthorUrls(builder.options)
  // A build reports them once from its client output; the dev server has no bundle to wait for.
  if (builder.site.command === "serve") reportInvalidAuthorUrls(builder)
}

/** Warn about each invalid author URL once, however often the publication refreshes. */
export function reportInvalidAuthorUrls(builder: PublicationBuilder): void {
  builder.warnedAuthorUrls ??= new Set()
  warnInvalidAuthorUrls(builder.invalidAuthorUrls ?? [], builder.warnedAuthorUrls)
}

async function prepareAll(
  builder: PublicationBuilder,
  input: { config: ResolvedConfig; locales: Array<string | undefined> }
): Promise<PreparedPublication[]> {
  const result = []
  // A pinned buildTime keeps visibility stable across refreshes; otherwise use the current time.
  const now = input.config.buildTime === undefined ? new Date() : new Date(input.config.buildTime)
  // Validate every locale and image before replacing any generated routes.
  for (const localeId of input.locales)
    result.push(
      await preparePublication({
        options:
          builder.site.command === "serve"
            ? { ...builder.options, images: { ...builder.options.images, provider: undefined } }
            : builder.options,
        config:
          builder.site.command === "serve" && input.config.images != null
            ? { ...input.config, images: { ...input.config.images, provider: undefined } }
            : input.config,
        imageSession: builder.site.imageSession,
        routesDir: builder.site.routesDir,
        publicDir: builder.site.publicDir,
        localeId,
        now,
      })
    )
  return result
}

async function validateDirectories(directories: string[], source: string): Promise<void> {
  for (const directory of directories) {
    if (isInside(source, directory) || isInside(directory, source))
      throw new Error("[ardo] Publication source and generated route directories must not overlap.")
    const existing = await fs.readdir(directory).catch((error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return [] as string[]
      throw error
    })
    if (existing.length > 0 && !existing.includes(MARKER))
      throw new Error(
        `[ardo] Refusing to replace handwritten publication routes in ${directory}. Choose another publication.to directory.`
      )
  }
}

async function writeRoutes(
  directories: string[],
  prepared: PreparedPublication[]
): Promise<{
  sources: Map<string, string>
  posts: Map<string, PublicationPostBinding>
  listingDates: Map<string, string>
}> {
  const sources = new Map<string, string>()
  const posts = new Map<string, PublicationPostBinding>()
  const listingDates = new Map<string, string>()
  for (const directory of directories) {
    await fs.rm(directory, { recursive: true, force: true })
    await fs.mkdir(directory, { recursive: true })
    await fs.writeFile(path.join(directory, MARKER), "Generated by Ardo.\n")
  }
  for (const publication of prepared) {
    for (const route of publication.routes) {
      await fs.mkdir(path.dirname(route.filePath), { recursive: true })
      await writeRoute(route)
      if (route.sourceFile != null) sources.set(route.filePath, route.sourceFile)
      if (route.post != null) posts.set(normalizePath(route.filePath), route.post)
      else if (route.lastmod != null) listingDates.set(normalizePath(route.filePath), route.lastmod)
    }
  }
  return { sources, posts, listingDates }
}

/** Write a route and give it the date of its content, so a rewrite does not look like an edit. */
async function writeRoute(route: PublicationRoute): Promise<void> {
  await fs.writeFile(route.filePath, route.content)
  if (route.lastmod == null) return
  const date = new Date(route.lastmod)
  await fs.utimes(route.filePath, date, date)
}

export function isInside(file: string, directory: string): boolean {
  const relative = path.relative(directory, file)
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative))
}
