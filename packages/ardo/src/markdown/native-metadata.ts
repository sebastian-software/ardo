import type {
  CompileJsxOptions,
  JsxModuleResult,
  JsxRenderOptions,
  JsxResult,
  TextExtraction,
} from "ferromark"

import { parse as parseYaml } from "yaml"

import type { MarkdownConfig } from "../config/types"

import { contentErrorAtByte, locateContentError } from "./content-error"
import { getCodeCompiler } from "./code-compiler"

export type NativeMarkdownFormat = "md" | "mdx"

type MarkdownSourceOptions = MarkdownConfig & { file?: string; trackReferences?: boolean }

export type NativeMarkdownHeading = {
  end: number
  id?: string
  level: number
  start: number
  text: string
}

export type NativeMarkdownMetadata = {
  content: string
  frontmatter: Record<string, unknown>
  headings: NativeMarkdownHeading[]
}

const nativeOptionKeys = [
  "tableAttributes",
  "headingAttributes",
  "cjkEmphasis",
  "imageAttributes",
  "imageCaptions",
  "extendedAttributes",
  "bracketedSpans",
  "blockquoteAttributions",
  "insertions",
  "guillemetDigraphs",
  "tables",
  "mergedTableCells",
  "strikethrough",
  "superscript",
  "subscript",
  "taskLists",
  "autolinkLiterals",
  "footnotes",
  "highlight",
  "inlineFootnotes",
  "allowLinkRefs",
  "math",
  "callouts",
  "definitionLists",
  "lineComments",
  "typography",
  "passes",
  "headingOffset",
  "headingIdPrefix",
] as const satisfies ReadonlyArray<keyof MarkdownConfig>

const defaultCalloutComponents = {
  caution: "Danger",
  important: "Info",
  note: "Note",
  tip: "Tip",
  warning: "Warning",
}

/**
 * Build compile options shared by the route compiler and metadata consumers.
 * Engine syntax and ordered native passes are forwarded from the public config;
 * module grammar and heading identity stay under Ardo's control.
 */
export function getNativeMarkdownCompileOptions(
  markdownConfig: MarkdownConfig = {},
  options: {
    codeBlockComponent?: string
    componentPrefix?: string
    format: NativeMarkdownFormat
    headingIds?: boolean
  }
): CompileJsxOptions {
  const forwarded: Partial<CompileJsxOptions> = {}
  for (const key of nativeOptionKeys) {
    const value = markdownConfig[key]
    if (value !== undefined) {
      Object.assign(forwarded, { [key]: value })
    }
  }

  return {
    footnotes: true,
    autolinkLiterals: true,
    ...forwarded,
    format: options.format,
    frontMatter: true,
    headingIds: options.headingIds ?? markdownConfig.anchor ?? true,
    calloutComponents: defaultCalloutComponents,
    ...(options.codeBlockComponent == null
      ? {}
      : { codeBlockComponent: options.codeBlockComponent }),
    ...(options.componentPrefix == null ? {} : { componentPrefix: options.componentPrefix }),
  }
}

/**
 * Read route metadata with the same native parser and heading planner used by
 * generated route modules. Heading ranges returned here index `content` as
 * UTF-8 byte offsets, which lets search excerpt boundaries remain exact.
 */
export function readNativeMarkdownMetadata(
  source: string,
  format: NativeMarkdownFormat,
  markdownConfig: MarkdownSourceOptions = {}
): NativeMarkdownMetadata & { frontmatterSource?: string; searchText: TextExtraction } {
  const { prepared, frontmatter, renderOptions } = prepareNativeMarkdown(
    source,
    format,
    markdownConfig
  )
  // Metadata consumers need final heading planning, but never highlighted JSX.
  const result = prepared.render(renderOptions, () => "<pre />")
  const { headingIds, headingOffset, headingIdPrefix, omitTitleHeading, callouts } = renderOptions
  return {
    ...createNativeMarkdownMetadata(source, frontmatter, result),
    ...(prepared.metadata.frontMatter == null
      ? {}
      : { frontmatterSource: prepared.metadata.frontMatter }),
    // Analyze the complete prepared tree; heading slices can contain unmatched JSX wrappers.
    searchText: prepared.extractText({
      includeBlockCode: false,
      headingIds,
      headingOffset,
      headingIdPrefix,
      omitTitleHeading,
      callouts,
    }),
  }
}

/** Prepare per invocation so HMR always uses the current source and options. */
export function prepareNativeMarkdown(
  source: string,
  format: NativeMarkdownFormat,
  { file, ...markdownConfig }: MarkdownSourceOptions = {}
) {
  try {
    const route = prepareMarkdown(source, format, markdownConfig)
    if (file != null && format === "md" && source.includes("<"))
      assertMarkdownHtmlPolicy(file, source, route.prepared)
    return route
  } catch (error) {
    throw file == null ? error : locateContentError(file, source, error)
  }
}

function assertMarkdownHtmlPolicy(
  file: string,
  source: string,
  prepared: ReturnType<typeof prepareMarkdown>["prepared"]
) {
  const bytes = Buffer.from(source)
  const diagnostic = prepared.projectMarkdown().diagnostics.find(({ code, start, end }) => {
    if (code !== "raw-html-omitted") return false
    const html = bytes.toString("utf8", start, end).trim()
    return !/^<br\s*\/?>$/iu.test(html) && !/^<!--(?:(?!-->)[\s\S])*-->$/u.test(html)
  })
  if (diagnostic != null) {
    throw contentErrorAtByte({
      file,
      source,
      offset: diagnostic.start,
      message: "raw HTML in Markdown requires a trusted .mdx route.",
    })
  }
}

function prepareMarkdown(
  source: string,
  format: NativeMarkdownFormat,
  markdownConfig: MarkdownConfig & { trackReferences?: boolean }
) {
  const {
    calloutComponents,
    codeComponents,
    codeBlockComponent,
    componentPrefix,
    headingIds,
    headingOffset,
    headingIdPrefix,
    callouts,
    omitTitleHeading,
    output: _output,
    ...preparationOptions
  } = getNativeMarkdownCompileOptions(markdownConfig, { format })
  const prepared = getCodeCompiler(markdownConfig).prepare(source, {
    ...preparationOptions,
    ...(markdownConfig.trackReferences == null
      ? {}
      : { trackReferences: markdownConfig.trackReferences }),
  })
  const frontmatter = parseNativeFrontmatter(
    prepared.metadata.frontMatter,
    prepared.metadata.frontMatterKind
  )
  const title = typeof frontmatter.title === "string" ? frontmatter.title : undefined
  const renderOptions: JsxRenderOptions = {
    calloutComponents,
    codeComponents,
    codeBlockComponent,
    componentPrefix,
    headingIds,
    headingOffset,
    headingIdPrefix,
    callouts,
    omitTitleHeading: title == null || title === "" ? omitTitleHeading : title,
  }
  return { prepared, frontmatter, renderOptions }
}

/** Normalize final rendered heading spans for route-manifest/search content. */
export function createNativeMarkdownMetadata(
  source: string,
  frontmatter: Record<string, unknown>,
  compiled: JsxModuleResult | JsxResult
): NativeMarkdownMetadata {
  const removedRanges = [
    ...(compiled.frontMatterSpan == null ? [] : [compiled.frontMatterSpan]),
    ...(compiled.omittedTitleHeadingSpan == null ? [] : [compiled.omittedTitleHeadingSpan]),
  ].sort((left, right) => left.start - right.start)
  const sourceBytes = Buffer.from(source, "utf8")
  const contentBytes = removeRanges(sourceBytes, removedRanges)
  const content = new TextDecoder().decode(contentBytes)

  return {
    content,
    frontmatter,
    headings: compiled.headings.map((heading) => {
      const removedBeforeStart = removedRanges.reduce(
        (total, range) => total + (range.end <= heading.start ? range.end - range.start : 0),
        0
      )
      const removedBeforeEnd = removedRanges.reduce(
        (total, range) => total + (range.end <= heading.end ? range.end - range.start : 0),
        0
      )

      return {
        ...heading,
        start: heading.start - removedBeforeStart,
        end: heading.end - removedBeforeEnd,
      }
    }),
  }
}

/** Parse YAML metadata discovered by Ferromark's native frontmatter parser. */
export function readNativeMarkdownFrontmatter(
  source: string,
  format: NativeMarkdownFormat,
  markdownConfig: MarkdownConfig = {}
): Record<string, unknown> {
  return prepareNativeMarkdown(source, format, markdownConfig).frontmatter
}

export function parseNativeFrontmatter(
  source: string | undefined,
  kind: "toml" | "yaml" | undefined
): Record<string, unknown> {
  if (source == null) return {}
  if (kind !== "yaml") {
    throw new Error(
      `[ardo] ${kind ?? "Unknown"} frontmatter is not supported in Ardo routes; use YAML frontmatter.`
    )
  }
  if (source.trim() === "") return {}

  const value: unknown = parseYaml(source, { prettyErrors: false })
  if (!isRecord(value)) {
    throw new Error("[ardo] YAML frontmatter must contain a mapping of fields.")
  }
  if (Object.keys(value).some((key) => key.trim() === "")) {
    throw new Error("[ardo] YAML frontmatter field names must not be empty.")
  }

  return value
}

function removeRanges(
  source: Uint8Array,
  ranges: ReadonlyArray<{ start: number; end: number }>
): Uint8Array {
  if (ranges.length === 0) return source

  const slices: Uint8Array[] = []
  let cursor = 0
  for (const range of ranges) {
    if (range.start < cursor || range.end < range.start || range.end > source.length) {
      throw new Error("[ardo] Ferromark returned an invalid Markdown source range.")
    }

    slices.push(source.subarray(cursor, range.start))
    cursor = range.end
  }
  slices.push(source.subarray(cursor))

  const content = new Uint8Array(slices.reduce((length, slice) => length + slice.length, 0))
  let offset = 0
  for (const slice of slices) {
    content.set(slice, offset)
    offset += slice.length
  }
  return content
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value != null && typeof value === "object" && !Array.isArray(value)
}
