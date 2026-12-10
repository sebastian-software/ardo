import fs from "node:fs"
import path from "node:path"
import type { ImagesConfig } from "../images/types"
import type { ResolvedConfig } from "../config/types"
import { type ContentSourceMapping, resolveContentSourceTarget } from "./content-sources"
import type { PrepareRouteImages } from "./mdx-compile"
import type { ImageSession } from "./image-session"
import { collectImageInputs } from "./image-references"
import { resolveImagesConfig } from "../config/images"
import type { PublicationPostBinding } from "./publication-routes"
import { prepareImage } from "./image-pipeline"

export function preparePageImages(input: {
  file: string
  config: ResolvedConfig
  options: ImagesConfig
  session: ImageSession
  content: ContentSourceMapping[]
  routesDir: string
  publicDir?: string
  /** Receives the image files this page reads; the session's set receives them too. */
  dependencies: Set<string>
}): PrepareRouteImages {
  return async ({ prepared, frontmatter }) => {
    const result = Object.create(null)
    const source = originalFile(input)
    try {
      for (const [src, image] of collectImageInputs({
        data: frontmatter,
        prepared,
        markdown: input.config.markdown,
      })) {
        if (/^(?:https?:)?\/\//iu.test(src)) continue
        result[src] = await prepareImage({
          image,
          ...source,
          publicDir: input.publicDir,
          root: input.config.root,
          base: input.config.deploymentBase,
          config: input.options,
          assets: input.session.assets,
          dependencies: input.dependencies,
        })
      }
    } finally {
      for (const file of input.dependencies) input.session.dependencies.add(file)
    }
    return result
  }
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
  if (
    input.options == null ||
    state.resolvedConfig == null ||
    state.publicationPost?.(file) != null
  )
    return {}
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
      options: {
        ...resolveImagesConfig(input.options, input.legacy),
        ...(state.command === "serve" ? { provider: undefined } : {}),
      },
    }),
  }
}
