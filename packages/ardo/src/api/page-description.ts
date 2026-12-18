import { toHtml } from "ferromark"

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

/** Stands in for an inline code span while sentences are found; no source text contains it. */
const CODE = /(\d+)/gu

/** Elements that start or end a block of text in Ferromark's HTML. */
const BLOCK_TAG =
  /<\/?(?:p|li|ul|ol|h[1-6]|blockquote|table|thead|tbody|tr|td|th|hr|div|details|summary)\b[^>]*>/gu

/**
 * A page's meta description: the first sentence of the summary as the page shows it, in plain
 * text, or a localized "API reference for" line when the source has no summary.
 */
export function apiPageDescription(name: string, comment: ApiComment, labels: ApiLabels): string {
  const summary = firstSentence(firstProseBlock(comment.description))
  const fallback = labels.pageDescription ?? englishApiLabels.pageDescription
  return truncate(summary === "" ? (fallback?.(name) ?? name) : summary)
}

/** The description of the API index page, in the page's language. */
export function apiIndexDescription(labels: ApiLabels): string {
  return truncate(labels.indexDescription ?? englishApiLabels.indexDescription ?? "")
}

/**
 * The plain text of the summary's first block that shows prose, such as a paragraph or the first
 * list item. The whole summary is converted the way the page renders it, with escaped tags and
 * linked names, so emphasis closes and reference links resolve. Code blocks are left out; each
 * inline code span becomes a placeholder, and `codes` holds its text.
 */
function firstProseBlock(description: string): { text: string; codes: string[] } {
  const codes: string[] = []
  const html = toHtml(renderLinks(description, noLinks))
    .replaceAll(/<pre\b[\s\S]*?<\/pre>/gu, "\n")
    .replaceAll(/<code\b[^>]*>([\s\S]*?)<\/code>/gu, (_match, code: string) => {
      codes.push(decodeEntities(code))
      return `${codes.length - 1}`
    })
  const text = html
    .split(BLOCK_TAG)
    .map((block) => decodeEntities(block.replaceAll(/<[^>]*>/gu, "")).replaceAll(/\s+/gu, " "))
    .find((block) => block.trim() !== "")
  return { text: text?.trim() ?? "", codes }
}

/**
 * Up to the first `.`, `!`, or `?` before a space, unless it ends "e.g." or "etc.". Code spans are
 * placeholders here, so their punctuation never ends a sentence; they are restored afterwards.
 */
function firstSentence({ text, codes }: { text: string; codes: string[] }): string {
  let sentence = text
  for (const end of text.matchAll(/[.!?]+["'”’)\]]*(?=\s|$)/gu)) {
    const before = /(?:^|[^\p{L}.])((?:\p{L}\.?)*\p{L})\.$/u.exec(text.slice(0, end.index + 1))
    if (end[0] === "." && before != null && ABBREVIATIONS.has(before[1].toLowerCase())) continue
    sentence = text.slice(0, end.index + end[0].length)
    break
  }
  return sentence.replaceAll(CODE, (_match, index: string) => codes[Number(index)] ?? "").trim()
}

/** The characters Ferromark's HTML spells as references. */
function decodeEntities(html: string): string {
  return html.replaceAll(/&(?:#(\d+)|#x([\da-f]+)|(lt|gt|quot|apos|amp));/giu, (_match, ...ref) => {
    const [decimal, hex, name] = ref as [string?, string?, string?]
    if (decimal != null) return String.fromCodePoint(Number(decimal))
    if (hex != null) return String.fromCodePoint(Number.parseInt(hex, 16))
    const named: Record<string, string> = { lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" }
    return named[(name ?? "").toLowerCase()] ?? ""
  })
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
