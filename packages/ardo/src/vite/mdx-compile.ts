import type { CodeHooks, JsxModuleMap, JsxModuleResult } from "ferromark"

import type { PostImage } from "../images/types"
import type { ArdoConfig, PageFrontmatter } from "../config/types"

import {
  createNativeMarkdownMetadata,
  type NativeMarkdownFormat,
  type NativeMarkdownMetadata,
  prepareNativeMarkdown,
} from "../markdown/native-metadata"
import { locateContentError } from "../markdown/content-error"
import { getArdoCodeHooks } from "../markdown/code-hooks"
import { buildToc, resolveTocLevels } from "../markdown/toc"
import { parsePageFrontmatterMetadata } from "./page-metadata"
import type { PublicationPostBinding } from "./publication-routes"
import { collectImageInputs, isLocalPageImage } from "./image-references"
import { FREEZE_SOURCE } from "./publication-freeze"
import { builtInBindings, provideReferencedBuiltIns } from "./mdx-built-ins"

/** What the document's ESM exports and binds at the top level, as Ferromark reports it. */
type AuthoredScope = { bindings: Set<string>; exports: Set<string> }

/**
 * Names the code appended to Ferromark's module declares. Ferromark rejects an
 * authored declaration of one of them, so no pass over the document is needed
 * to find free names.
 */
const routeBindings = [
  "_ArdoPageDataProvider",
  "_ArdoPostFrame",
  "_ArdoPublicationTags",
  "_ardoFreeze",
  "_ardoMissingMdxReference",
  "_ardoFrontmatter",
  "_ardoMarkdownPath",
  "_ardoPostMeta",
  "_ardoPostView",
  "_ardoPublications",
  "_ardoRoute",
  "_ardoTagArchive",
  "_ardoTagLabel",
  "_ardoToc",
  ...builtInBindings,
]

/**
 * Compile a Markdown or MDX route with Ferromark's MDX module output and append
 * Ardo's route exports. Ferromark owns the module contract: authored ESM, the
 * layout, component resolution, and the source map. Appended imports are
 * hoisted, so `result.map` stays valid for the whole module.
 */
export function compileMdxRouteModule(input: MdxRouteInput) {
  return renderMdxRouteModule(input, prepareMdxRoute(input))
}

/** Compile a page for preflight and identify dependencies that need Vite's normal resolver. */
export function inspectMdxRouteModule(input: MdxRouteInput, processPublicImages: boolean) {
  const route = prepareMdxRoute(input, true)
  const { prepared, frontmatter } = route
  const result = renderMdxRouteModule(input, route)
  const images = collectImageInputs({
    prepared,
    data: processPublicImages ? frontmatter : {},
    markdown: input.markdownConfig,
  })
  return {
    ...result,
    needsBundle:
      prepared.metadata.esm.length > 0 ||
      [...images.keys()].some((src) => isLocalPageImage(src, processPublicImages)),
    // Ferromark only emits these lookups for names unresolved by authored ESM.
    runtimeComponents: [
      ...result.code.matchAll(
        /_ardoMissingMdxReference\("([\w.]+)", (?:true|false), _components\)/gu
      ),
    ].map((match) => match[1]),
  }
}

/** A parsed route and, when images are configured, the local images it renders. */
export type PreparedMdxRoute = {
  route: ReturnType<typeof prepareMdxRoute>
  images?: Record<string, PostImage>
}

/** Parse a route and prepare its images, so a caller can tell whether it renders any. */
export async function prepareMdxRouteWithImages(input: MdxRouteInput): Promise<PreparedMdxRoute> {
  const route = prepareMdxRoute(input)
  return { route, images: await input.prepareImages?.(route, input.source) }
}

/** Compile a route with highlighting and, when configured, Mermaid diagrams. */
export async function compileMdxRouteModuleWithCode(
  input: MdxRouteInput,
  prepared?: PreparedMdxRoute
): Promise<{ code: string; map: JsxModuleMap; markdownPath?: string }> {
  const { route, images } = prepared ?? (await prepareMdxRouteWithImages(input))
  const codeHooks = await getArdoCodeHooks(input.markdownConfig, {
    languages: route.prepared.metadata.codeBlocks.map((block) => block.language),
    source: input.source,
    sourcePath: input.id,
  })
  return renderMdxRouteModule(input, route, { codeHooks, images })
}

export type PrepareRouteImages = (
  route: ReturnType<typeof prepareMdxRoute>,
  source: string
) => Promise<Record<string, PostImage>>

export type MdxRouteInput = {
  prepareImages?: PrepareRouteImages
  format: NativeMarkdownFormat
  id: string
  markdownConfig: ArdoConfig["markdown"]
  /** URL of the page's Markdown file, when the build writes one for this route. */
  pageMarkdownPath?: string
  /** Set for a generated publication post: the frame and modules the route mounts. */
  publicationPost?: PublicationPostBinding
  source: string
  refresh?: boolean
}

function prepareMdxRoute(input: MdxRouteInput, trackReferences = input.prepareImages != null) {
  return prepareNativeMarkdown(input.source, input.format, {
    ...input.markdownConfig,
    trackReferences,
    file: input.id,
  })
}

function renderMdxRouteModule(
  input: MdxRouteInput,
  { prepared, frontmatter, renderOptions }: ReturnType<typeof prepareMdxRoute>,
  { codeHooks, images }: { codeHooks?: CodeHooks; images?: Record<string, PostImage> } = {}
): { code: string; map: JsxModuleMap; markdownPath?: string } {
  const { componentPrefix: _componentPrefix, ...moduleOptions } = renderOptions
  const render = () =>
    prepared.renderModule(
      {
        ...moduleOptions,
        codeBlockComponent: "_components.CodeBlock",
        providerImportSource: "ardo/mdx-provider",
        filename: input.id,
        defaultExport: false,
        reservedBindings: [
          ...routeBindings,
          ...(input.prepareImages == null ? [] : ["_ardoImages"]),
          ...(input.refresh === true
            ? [
                "ArdoMdxRoute",
                "$RefreshReg$",
                "$RefreshSig$",
                "_ardoRefresh",
                "__ardoRouteMetadata",
              ]
            : []),
        ],
      },
      codeHooks
    )
  let result: JsxModuleResult
  try {
    result = render()
  } catch (error) {
    throw locateContentError(input.id, input.source, error)
  }
  const metadata = createNativeMarkdownMetadata(input.source, frontmatter, result)
  const pageFrontmatter = parsePageFrontmatterMetadata(metadata.frontmatter)
  const markdownPath = pageFrontmatter.llms === false ? undefined : input.pageMarkdownPath
  // Ardo edits generated frontmatter through the file watcher. An MDX page can instead
  // define its own route data in ESM, so make those changes visible to React Refresh too.
  const authoredRouteMetadata =
    input.refresh === true &&
    ["frontmatter", "handle", "meta"].some(
      (name) => result.exports.includes(name) || result.bindings.includes(name)
    )
      ? `\nexport const __ardoRouteMetadata = ${JSON.stringify(JSON.stringify(prepared.metadata.esm.map(({ value }) => value)))};\n`
      : ""
  return {
    code:
      provideReferencedBuiltIns(formatMissingReference(result.code)) +
      createRouteCode({
        metadata,
        toc: buildToc(
          metadata.headings,
          resolveTocLevels(pageFrontmatter.outline, input.markdownConfig?.toc?.level)
        ),
        markdownPath,
        publicationPost: input.publicationPost,
        refresh: input.refresh,
        result,
        images,
      }) +
      authoredRouteMetadata,
    map: result.map,
    ...(markdownPath === undefined ? {} : { markdownPath }),
  }
}

/** Keep Ferromark's resolution checks and enrich the message using the runtime provider. */
function formatMissingReference(code: string): string {
  const checks = /^( {2}if \(!.+\) )_missingMdxReference\(("[\w.]+"), (true|false)\);$/gmu
  const formatted = code.replaceAll(
    checks,
    "$1throw _ardoMissingMdxReference($2, $3, _components);"
  )
  return formatted === code
    ? code
    : `${formatted}\nimport { missingMdxReference as _ardoMissingMdxReference } from "ardo/mdx-provider";\n`
}

function createRouteCode(input: {
  metadata: NativeMarkdownMetadata
  markdownPath: string | undefined
  toc: ReturnType<typeof buildToc>
  publicationPost: PublicationPostBinding | undefined
  refresh?: boolean
  result: JsxModuleResult
  images?: Record<string, PostImage>
}): string {
  const scope: AuthoredScope = {
    bindings: new Set(input.result.bindings),
    exports: new Set(input.result.exports),
  }
  const frontmatter = scope.bindings.has("frontmatter")
    ? "frontmatter"
    : JSON.stringify(input.metadata.frontmatter)
  // `llms: false` removes the page's Markdown file, so the page has no link to it either.
  const markdownPath =
    input.markdownPath === undefined ? "" : ` markdownPath={${JSON.stringify(input.markdownPath)}}`
  const post = input.publicationPost
  if (post?.view != null && (scope.exports.has("meta") || scope.bindings.has("meta")))
    throw new Error(
      `[ardo] ${post.sourceFile} exports meta, but publication.components.post supplies the metadata of every post, and a post's own meta would drop its canonical, Open Graph, and feed links. Remove the post's meta export; to vary a post's metadata, read its fields in the post module's meta.`
    )
  const content =
    post == null
      ? "<MDXContent {...props} />"
      : "<_ArdoPublicationTags label={_ardoTagLabel} archive={_ardoTagArchive}><_ArdoPostFrame post={_ardoFrontmatter._ardoPost}><MDXContent {...props} /></_ArdoPostFrame></_ArdoPublicationTags>"
  const routeName = input.refresh === true ? "ArdoMdxRoute" : "_ardoRoute"
  const lines = [
    `import { ArdoPageDataProvider as _ArdoPageDataProvider } from "ardo/runtime";`,
    ...(post == null ? [] : createPostFrameCode(post)),
    `const _ardoFrontmatter = ${frontmatter};`,
    ...(post == null ? [] : ["_ardoFreeze(_ardoFrontmatter._ardoPost);"]),
    ...(input.images == null || Object.keys(input.images).length === 0
      ? []
      : [`const _ardoImages = ${JSON.stringify(input.images)};`]),
    `const _ardoToc = ${JSON.stringify(input.toc)};`,
    ...createDataExport("frontmatter", "_ardoFrontmatter", scope),
    ...createDataExport("toc", "_ardoToc", scope),
    ...createHandleExport(input.metadata.frontmatter, scope),
    `function ${routeName}(props = {}) {`,
    `  return <_ArdoPageDataProvider frontmatter={_ardoFrontmatter} toc={_ardoToc}${markdownPath}${input.images == null || Object.keys(input.images).length === 0 ? "" : " images={_ardoImages}"}>${content}</_ArdoPageDataProvider>;`,
    `}`,
    `export default ${routeName};`,
  ]
  return `\n${lines.join("\n")}\n`
}

/** Export Ardo's value unless the document exports or binds the name itself. */
function createDataExport(
  name: "frontmatter" | "toc",
  local: string,
  scope: AuthoredScope
): string[] {
  if (scope.exports.has(name)) return []
  if (scope.bindings.has(name)) return [`export { ${name} };`]
  return [`export { ${local} as ${name} };`]
}

/**
 * A generated publication post mounts its frame here rather than in the global MDX wrapper, so the
 * site's post module is part of post routes only. `_ardoPostMeta` lets the site module's `meta`
 * export extend or replace the metadata that `transformMarkdownMeta` derives for the post.
 */
function createPostFrameCode(post: PublicationPostBinding): string[] {
  const view = post.view
  return [
    view == null
      ? `import { ArdoPost as _ArdoPostFrame, ArdoPublicationTags as _ArdoPublicationTags } from "ardo/ui";`
      : `import { ArdoPublicationTags as _ArdoPublicationTags } from "ardo/ui";`,
    ...(view == null
      ? []
      : [
          `import * as _ardoPostView from ${JSON.stringify(view)};`,
          `import { publications as _ardoPublications } from "virtual:ardo/publication";`,
          `const _ArdoPostFrame = _ardoPostView.default;`,
        ]),
    post.tagLabel == null
      ? "const _ardoTagLabel = undefined;"
      : `import _ardoTagLabel from ${JSON.stringify(post.tagLabel)};`,
    `const _ardoTagArchive = ${JSON.stringify(post.tagArchive)};`,
    // Shared with the frame and `meta`; frozen so a mutation cannot change what either renders.
    `${FREEZE_SOURCE}`,
    "function _ardoPostMeta(page) {",
    `  const defaults = [...page, ...${JSON.stringify(post.feeds)}];`,
    ...(view == null
      ? ["  return defaults;"]
      : [
          "  const meta = _ardoPostView.meta;",
          `  return meta == null ? defaults : meta({ publication: _ardoPublications[${JSON.stringify(post.publication)}], post: _ardoFrontmatter._ardoPost, defaults });`,
        ]),
    "}",
  ]
}

function createHandleExport(frontmatter: PageFrontmatter, scope: AuthoredScope): string[] {
  const { layout, fullWidth, contentWidth } = frontmatter
  const handle = {
    ...(layout === "bare" || layout === "default" ? { layout } : {}),
    ...(typeof fullWidth === "boolean" ? { fullWidth } : {}),
    ...(contentWidth === "reading" || contentWidth === "page" ? { contentWidth } : {}),
  }
  if (Object.keys(handle).length === 0 || scope.exports.has("handle")) return []
  if (scope.bindings.has("handle")) return ["export { handle };"]
  return [`export const handle = ${JSON.stringify(handle)};`]
}
