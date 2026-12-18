import type { ImageSession } from "./image-session"
import path from "node:path"
import type { Plugin, ResolvedConfig as ViteConfig } from "vite"
import type { ResolvedConfig } from "../config/types"
import type { PublicationConfig } from "../publication/types"
import { configurePublicationDev } from "./publication-dev"
import { normalizePath } from "./path-utils"
import { publicationModuleCode } from "./publication-module"
import type { PublicationPostBinding } from "./publication-routes"
import { isGeneratedPublicationFile } from "./publication-dev-cache"
import {
  isInside,
  PUBLICATION_ID,
  RESOLVED_PUBLICATION_ID,
  refreshPublication,
  reportInvalidAuthorUrls,
  type PublicationBuilder,
} from "./publication-materialize"

/** What the publication shares with the rest of the Ardo plugin. */
export type PublicationSite = {
  resolvedConfig?: ResolvedConfig
  routesDir: string
  publicDir?: string
  imageSession?: ImageSession
  command?: "build" | "serve"
  /** The binding of a generated post route, or undefined for any other file. */
  publicationPost?: (file: string) => PublicationPostBinding | undefined
  /** The newest post date of a generated index or tag archive route, for its sitemap entry. */
  publicationListingDate?: (file: string) => string | undefined
  /** Set by the routes plugin of a dev server: forget what it read from rewritten route files. */
  forgetRouteSources?: (isAffected: (file: string) => boolean) => void
}

/** Own generated routes and assets; canonical content retains its original import provenance. */
export function createPublicationPlugin(options: PublicationConfig, site: PublicationSite): Plugin {
  const builder: PublicationBuilder = {
    options,
    site,
    prepared: [],
    publications: {},
    sources: new Map(),
    posts: new Map(),
    queue: Promise.resolve(),
    warnedAuthorUrls: new Set(),
  }
  // The Markdown compiler and metadata transform mount each post's frame from this binding.
  site.publicationPost = (file) => builder.posts.get(normalizePath(file))
  site.publicationListingDate = (file) => builder.listingDates?.get(normalizePath(file))
  return {
    name: "ardo:publication",
    enforce: "pre",
    config(userConfig) {
      const root = path.resolve(userConfig.root ?? process.cwd())
      return {
        server: {
          fs: { allow: [root, path.resolve(root, options.from)] },
          watch: { ignored: [(file) => isGeneratedPublicationFile(file, builder)] },
        },
      }
    },
    async configResolved(config) {
      validateSource(config, builder)
      await refreshPublication(builder)
    },
    resolveId(id, importer) {
      if (id === PUBLICATION_ID) return RESOLVED_PUBLICATION_ID
      if (importer == null || !id.startsWith(".")) return
      const original = builder.sources.get(importer.split("?", 1)[0])
      if (original != null) return this.resolve(id, original, { skipSelf: true })
    },
    load(id) {
      if (id !== RESOLVED_PUBLICATION_ID) return
      const config = site.resolvedConfig
      const locale =
        config?.i18n === false || config?.i18n == null ? "default" : config.i18n.defaultLocale
      return publicationModuleCode(builder.publications, locale)
    },
    generateBundle() {
      if (this.environment.name !== "client") return
      const emitted = new Set<string>()
      for (const publication of builder.prepared) {
        for (const asset of [
          ...(site.imageSession == null ? publication.assets.values() : []),
          ...publication.feeds,
        ]) {
          if (emitted.has(asset.fileName)) continue
          emitted.add(asset.fileName)
          this.emitFile({ type: "asset", fileName: asset.fileName, source: asset.source })
        }
      }
      // Reported from the client output: one build resolves its configuration several times.
      reportInvalidAuthorUrls(builder)
    },
    configureServer(server) {
      configurePublicationDev(server, builder)
    },
  }
}

function validateSource(config: ViteConfig, builder: PublicationBuilder): void {
  const source = path.resolve(config.root, builder.options.from)
  if (
    config.publicDir !== "" &&
    (isInside(source, config.publicDir) || isInside(config.publicDir, source))
  )
    throw new Error(
      "[ardo] publication.from must be outside Vite's publicDir; otherwise drafts and scheduled source files would be copied into public output."
    )
  const routesDir = path.resolve(config.root, builder.site.routesDir)
  if (isInside(source, routesDir) || isInside(routesDir, source))
    throw new Error(
      "[ardo] publication.from must be outside the routes directory; otherwise drafts and scheduled source files would be published as ordinary pages."
    )
  if (isInside(source, path.resolve(config.root, builder.site.resolvedConfig?.outDir ?? "build")))
    throw new Error("[ardo] publication.from must be outside the build output directory.")
}
