import type { PreparedJsxDocument } from "ferromark"
import fs from "node:fs"
import path from "node:path"
import type { ImagesConfig } from "../images/types"
import type { ResolvedConfig } from "../config/types"
import { prepareNativeMarkdown } from "../markdown/native-metadata"
import { type ContentSourceMapping, resolveContentSourceTarget } from "./content-sources"
import type { PrepareRouteImages } from "./mdx-compile"
import type { ImageSession } from "./image-session"
import { collectImageInputs, isImageReference } from "./image-references"
import { resolveImagesConfig } from "../config/images"
import type { PublicationPostBinding } from "./publication-routes"
import { prepareImage } from "./image-pipeline"

export function preparePageImages(input: {
  file: string
  config: ResolvedConfig
  options?: ImagesConfig
  session: ImageSession
  content: ContentSourceMapping[]
  routesDir: string
  publicDir?: string
  /** Receives the image files this page reads; the session's set receives them too. */
  dependencies: Set<string>
}): PrepareRouteImages {
  return async ({ prepared, frontmatter }, text) => {
    const result = Object.create(null)
    const source = originalFile(input)
    try {
      for (const [src, image] of collectImageInputs({
        data: input.options == null ? {} : frontmatter,
        prepared,
        markdown: input.config.markdown,
      })) {
        if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/iu.test(src)) continue
        if (input.options == null && src.startsWith("/")) continue
        try {
          result[src] = await prepareImage({
            originalOnly: input.options == null,
            assetFolder: "images",
            image,
            ...source,
            publicDir: input.publicDir,
            root: input.config.root,
            base: input.config.deploymentBase,
            config: input.options,
            assets: input.session.assets,
            dependencies: input.dependencies,
          })
        } catch (error) {
          const location = imageDiagnosticLocation({
            prepared,
            text,
            src,
            routeFile: input.file,
            sourceFile: source.sourceFile,
            markdown: input.config.markdown,
          })
          throw new Error(`[ardo] ${location}: Cannot prepare image ${src}. ${String(error)}`, {
            cause: error,
          })
        }
      }
    } finally {
      for (const file of input.dependencies) input.session.dependencies.add(file)
    }
    return result
  }
}

function imageDiagnosticLocation(input: {
  prepared: PreparedJsxDocument
  text: string
  src: string
  routeFile: string
  sourceFile: string
  markdown: ResolvedConfig["markdown"]
}): string {
  const { routeFile, sourceFile, src } = input
  if (routeFile !== sourceFile) {
    try {
      const text = fs.readFileSync(sourceFile, "utf8")
      const format = sourceFile.endsWith(".mdx") ? "mdx" : "md"
      const { prepared } = prepareNativeMarkdown(text, format, {
        ...input.markdown,
        trackReferences: true,
      })
      const location = imageLocation(prepared, text, src)
      if (location !== "") return sourceFile + location
    } catch {
      // The generated route still gives a valid location if its source was removed or changed.
    }
  }
  return routeFile + imageLocation(input.prepared, input.text, src)
}

/** Ferromark reports UTF-8 byte offsets, including frontmatter. */
function imageLocation(prepared: PreparedJsxDocument, text: string, src: string): string {
  const ref = prepared
    .collectReferences()
    .find((reference) => reference.destination === src && isImageReference(reference))
  const offset = (ref?.originalSpan ?? ref?.span)?.start
  if (offset == null) return ""
  const lines = Buffer.from(text).toString("utf8", 0, offset).split("\n")
  return `:${lines.length}:${(lines.at(-1)?.length ?? 0) + 1}`
}

/** Materialized content retains image paths relative to its canonical Markdown source. */
function originalFile(input: {
  file: string
  config: ResolvedConfig
  content: ContentSourceMapping[]
  routesDir: string
}): { sourceFile: string; contentRoot?: string } {
  for (const source of input.content) {
    const target = resolveContentSourceTarget(input.routesDir, source.to)
    const relative = path.relative(target, input.file)
    if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative))
      continue
    const from = path.resolve(input.config.root, source.from)
    return fs.statSync(from).isDirectory()
      ? { sourceFile: path.join(from, relative), contentRoot: from }
      : { sourceFile: from, contentRoot: path.dirname(from) }
  }
  return { sourceFile: input.file }
}

export function pageImagesContext(input: {
  state: {
    resolvedConfig?: ResolvedConfig
    routesDir: string
    publicDir?: string
    command?: "serve" | "build"
    publicationPost?: (file: string) => PublicationPostBinding | undefined
  }
  file: string
  options?: ImagesConfig
  legacy?: ImagesConfig
  session: ImageSession
  content: ContentSourceMapping[]
}): { prepareImages?: PrepareRouteImages; imageDependencies?: Set<string> } {
  const { state, file } = input
  if (state.resolvedConfig == null || state.publicationPost?.(file) != null) return {}
  // Each compilation of the page collects its own files, so an image edit reloads only its pages.
  const dependencies = new Set<string>()
  return {
    imageDependencies: dependencies,
    prepareImages: preparePageImages({
      ...input,
      dependencies,
      config: state.resolvedConfig,
      routesDir: state.routesDir,
      publicDir: state.publicDir,
      options:
        input.options == null
          ? undefined
          : {
              ...resolveImagesConfig(input.options, input.legacy),
              ...(state.command === "serve" ? { provider: undefined } : {}),
            },
    }),
  }
}
