import type { ThemeInput } from "@ferriki/core"

import {
  type CodeHooks,
  composeCodeHooks,
  createDiagramCodeRenderer,
  createLineHighlighter,
  type DiagramRenderer,
} from "ferromark"

import type { MarkdownConfig } from "../config/types"

import {
  defaultTheme,
  type FerrikiTheme,
  getHighlighter,
  isThemePair,
  loadLanguage,
  recordFallback,
  warnHighlightFailure,
} from "./ferriki"

const diagramRenderers = new Map<string, Promise<DiagramRenderer>>()
const plainLanguages = new Set(["", "text", "plain", "plaintext", "txt"])

/**
 * Code hooks for one document: Ferriki highlights fences through Ferromark's
 * highlighting stage, so Ferromark keeps titles, line annotations and the
 * CodeBlock component. With `markdown.mermaid`, Ferrigura replaces `mermaid`
 * fences with static SVG. Languages load before the synchronous render.
 */
export async function getArdoCodeHooks(
  markdownConfig: MarkdownConfig = {},
  input: { languages: Iterable<string | undefined>; source: string; sourcePath?: string }
): Promise<CodeHooks> {
  const theme = markdownConfig.theme ?? defaultTheme
  const mermaid = markdownConfig.mermaid ?? false
  const fences = [...input.languages]
  const languages = new Set(
    fences.filter(
      (language): language is string =>
        language != null &&
        !plainLanguages.has(language) &&
        !(mermaid !== false && language === "mermaid")
    )
  )
  const hooks = languages.size === 0 ? {} : await highlightHooks(theme, languages, input.sourcePath)
  if (mermaid === false || !fences.includes("mermaid")) return hooks
  // `auto` writes `light-dark()` colors, which follow the `color-scheme` that
  // Ardo's theme sets on the root element.
  const diagrams = createDiagramCodeRenderer(await getDiagramRenderer(mermaid), {
    colorScheme: "auto",
    onRenderError(error, { start }) {
      recordFallback()
      const at = start == null ? "" : `:${lineAt(input.source, start)}`
      console.warn(
        `[ardo] Could not render Mermaid diagram${input.sourcePath == null ? "" : ` in ${input.sourcePath}${at}`}; keeping it as code.`,
        error
      )
    },
  })
  return composeCodeHooks(diagrams, hooks)
}

async function highlightHooks(
  theme: FerrikiTheme,
  languages: Set<string>,
  sourcePath?: string
): Promise<CodeHooks> {
  const highlighter = await getHighlighter(theme)
  await Promise.all(
    [...languages].map((language) => loadLanguage(highlighter, language, sourcePath))
  )
  const loaded = new Set(highlighter.getLoadedLanguages())
  const highlight = createLineHighlighter(highlighter, {
    ...themeOption(theme),
    onHighlightError(error, { lang }) {
      warnHighlightFailure(error, lang, sourcePath)
    },
  })
  return {
    // Unloaded languages were reported while loading; keep them as plain code.
    highlightCodeBlock(...block) {
      const language = block[1]
      return language != null && loaded.has(highlighter.resolveLangAlias(language))
        ? highlight(...block)
        : null
    },
  }
}

function themeOption(theme: FerrikiTheme) {
  return isThemePair(theme)
    ? { themes: { light: themeName(theme.light), dark: themeName(theme.dark) } }
    : { theme: themeName(theme) }
}

function themeName(theme: ThemeInput): string {
  if (typeof theme === "string") return theme
  const name = (theme as { name?: unknown }).name
  if (typeof name !== "string") throw new TypeError("[ardo] Custom Ferriki themes need a name.")
  return name
}

async function getDiagramRenderer(
  mermaid: Exclude<MarkdownConfig["mermaid"], false | undefined>
): Promise<DiagramRenderer> {
  const config = mermaid === true ? {} : (mermaid.config ?? {})
  const key = JSON.stringify(config)
  let renderer = diagramRenderers.get(key)
  if (renderer == null) {
    renderer = import("@ferrigura/core").then(
      ({ Renderer }) => new Renderer(config),
      (error: unknown) => {
        diagramRenderers.delete(key)
        throw new Error(
          "[ardo] markdown.mermaid needs the optional @ferrigura/core package. Install it next to ardo.",
          { cause: error }
        )
      }
    )
    diagramRenderers.set(key, renderer)
  }
  return renderer
}

/** One-based line of a UTF-8 byte offset. */
function lineAt(source: string, byteOffset: number): number {
  const before = Buffer.from(source, "utf8").subarray(0, byteOffset).toString("utf8")
  return before.split("\n").length
}
