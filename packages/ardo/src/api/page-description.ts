import { prepareDocument } from "ferromark"

import type { ApiLabels } from "./labels"
import type { ApiComment } from "./types"

import { englishApiLabels } from "./labels"
import { renderLinks } from "./renderer-comments"

/** Without targets, linked names read as code, as on a page that cannot resolve them. */
const noLinks = new Map<string, string>()

/** Search result snippets show about this many characters of a description. */
const MAX_LENGTH = 160

/** A full stop after these words abbreviates them; it does not end the sentence. */
const ABBREVIATIONS = new Set(["e.g", "i.e", "etc", "vs", "cf"])

/**
 * A page's meta description: the first sentence of the summary as the page shows it, in plain
 * text, or a localized "API reference for" line when the source has no summary.
 */
export function apiPageDescription(name: string, comment: ApiComment, labels: ApiLabels): string {
  // The page renders the summary with escaped tags and linked names; read the same Markdown.
  const paragraph = firstProseParagraph(renderLinks(comment.description, noLinks))
  const summary = paragraph == null ? "" : plainText(firstSentence(paragraph))
  const fallback = labels.pageDescription ?? englishApiLabels.pageDescription
  return truncate(summary === "" ? (fallback?.(name) ?? name) : summary)
}

/** The description of the API index page, in the page's language. */
export function apiIndexDescription(labels: ApiLabels): string {
  return truncate(labels.indexDescription ?? englishApiLabels.indexDescription ?? "")
}

/** The Markdown of the first paragraph that shows text, past fenced and indented code blocks. */
function firstProseParagraph(markdown: string): string | undefined {
  const lines = markdown.split(/\r?\n/u)
  let paragraph: string[] = []
  for (let index = 0; index <= lines.length; index++) {
    const line = lines[index] ?? ""
    const fence = /^ {0,3}(`{3,}|~{3,})/u.exec(line)
    const indented = paragraph.length === 0 && /^(?: {4}|\t)/u.test(line)
    if (index < lines.length && line.trim() !== "" && fence == null && !indented) {
      paragraph.push(line)
      continue
    }
    const text = paragraph.join("\n")
    if (plainText(text) !== "") return text
    paragraph = []
    if (fence != null) index = fenceEnd(lines, index, fence[1])
  }
  return undefined
}

/** The line that closes the code fence opened at `start`, or the end of the text. */
function fenceEnd(lines: readonly string[], start: number, marker: string): number {
  const close = lines.findIndex((line, index) => index > start && line.trim().startsWith(marker))
  return close === -1 ? lines.length : close
}

/** The text a reader sees, as search and `llms.txt` read pages, on one line. */
function plainText(markdown: string): string {
  return prepareDocument(markdown, { format: "md" })
    .extractText({ includeBlockCode: false })
    .text.replaceAll(/\s+/gu, " ")
    .trim()
}

/**
 * The Markdown up to the first sentence end: `.`, `!`, or `?` before a space, outside inline
 * code, and not after "e.g." or "etc.".
 */
function firstSentence(markdown: string): string {
  // Same length, so an index in the masked text is an index in the Markdown.
  const masked = markdown.replaceAll(/(`+)[^`]*?\1/gu, (code) => "x".repeat(code.length))
  for (const end of masked.matchAll(/[.!?]+["'”’)\]*_]*(?=\s|$)/gu)) {
    const before = /(?:^|[^\p{L}.])((?:\p{L}\.?)*\p{L})\.$/u.exec(masked.slice(0, end.index + 1))
    if (end[0] === "." && before != null && ABBREVIATIONS.has(before[1].toLowerCase())) continue
    return markdown.slice(0, end.index + end[0].length)
  }
  return markdown
}

/** At most MAX_LENGTH characters, cut at a word where possible and never inside a character. */
function truncate(text: string): string {
  const graphemes = [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text)]
  if (graphemes.length <= MAX_LENGTH) return text
  const cut = graphemes
    .slice(0, MAX_LENGTH - 1)
    .map(({ segment }) => segment)
    .join("")
  const space = cut.lastIndexOf(" ")
  const words = space > cut.length / 2 ? cut.slice(0, space) : cut
  return `${words.replace(/[\s,;:.]+$/u, "")}…`
}
