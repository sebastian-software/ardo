import { toHtml } from "ferromark"

import type { ApiLabels } from "./labels"
import type { ApiComment } from "./types"

import { englishApiLabels } from "./labels"
import { renderLinks } from "./renderer-comments"
import type { Links } from "./renderer-markdown"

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
 * text, or a localized "API reference for" line when the source has no summary. With the page's
 * `links`, linked names read as their labels, as in the page body.
 */
export function apiPageDescription(
  name: string,
  comment: ApiComment,
  { labels, links = noLinks }: { labels: ApiLabels; links?: Links }
): string {
  const { text, codes } = firstProseBlock(comment.description, links)
  const summary = truncate(firstSentence(text), codes)
  // A summary of only blank code has nothing to show.
  if (summary.trim() !== "") return summary
  const fallback = labels.pageDescription ?? englishApiLabels.pageDescription
  return truncate(fallback?.(name) ?? name)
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
function firstProseBlock(description: string, links: Links): { text: string; codes: string[] } {
  const codes: string[] = []
  const html = toHtml(renderLinks(description, links))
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
 * still placeholders, so their punctuation never ends a sentence.
 */
function firstSentence(text: string): string {
  for (const end of text.matchAll(/[.!?]+["'”’)\]]*(?=\s|$)/gu)) {
    const before = /(?:^|[^\p{L}.])((?:\p{L}\.?)*\p{L})\.$/u.exec(text.slice(0, end.index + 1))
    if (end[0] === "." && before != null && ABBREVIATIONS.has(before[1].toLowerCase())) continue
    return text.slice(0, end.index + end[0].length).trim()
  }
  return text.trim()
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

/** A character as a reader counts it, or a whole code span, which a cut never splits. */
type Unit = { source: string; text: string; width: number }

/**
 * At most MAX_LENGTH characters with code spans restored, cut at a word where possible. A cut
 * never splits a character or a code span; empty when not even the first span fits.
 */
function truncate(text: string, codes: readonly string[] = []): string {
  const units = toUnits(text, codes)
  const width = (list: readonly Unit[]) => list.reduce((sum, unit) => sum + unit.width, 0)
  const restore = (list: readonly Unit[]) => list.map((unit) => unit.text).join("")
  if (width(units) <= MAX_LENGTH) return restore(units)
  const kept: Unit[] = []
  let used = 0
  for (const unit of units) {
    if (used + unit.width > MAX_LENGTH - 1) break
    kept.push(unit)
    used += unit.width
  }
  const space = kept.map((unit) => unit.source).lastIndexOf(" ")
  const words = space > 0 && width(kept.slice(0, space)) > used / 2 ? kept.slice(0, space) : kept
  // Trim trailing prose punctuation only; a code span keeps its last character.
  while (words.length > 0 && /^[\s,;:.]$/u.test(words.at(-1)?.source ?? "")) words.pop()
  const cut = restore(words)
  return cut.trim() === "" ? "" : `${cut}…`
}

/** The characters of `text`, with each code placeholder as one unit holding the span's text. */
function toUnits(text: string, codes: readonly string[]): Unit[] {
  const units: Unit[] = []
  let last = 0
  for (const match of text.matchAll(CODE)) {
    for (const unit of characters(text.slice(last, match.index))) units.push(unit)
    const code = codes[Number(match[1])] ?? ""
    units.push({ source: match[0], text: code, width: characters(code).length })
    last = match.index + match[0].length
  }
  // A loop, not a spread: a very long summary has more characters than a call takes arguments.
  for (const unit of characters(text.slice(last))) units.push(unit)
  return units
}

function characters(text: string): Unit[] {
  return [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text)].map(
    ({ segment }) => ({ source: segment, text: segment, width: 1 })
  )
}
