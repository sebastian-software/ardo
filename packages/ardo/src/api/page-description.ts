import { prepareDocument } from "ferromark"

import type { ApiLabels } from "./labels"
import type { ApiComment } from "./types"

import { englishApiLabels } from "./labels"
import { LINK_TAG } from "./type-links"

/** Search result snippets show about this many characters of a description. */
const MAX_LENGTH = 160

/** A full stop after these words abbreviates them; it does not end the sentence. */
const ABBREVIATIONS = new Set(["e.g", "i.e", "etc", "vs", "cf"])

/**
 * A page's meta description: the first sentence of the declaration's summary as plain text, or a
 * localized "API reference for" line when the source has no summary.
 */
export function apiPageDescription(name: string, comment: ApiComment, labels: ApiLabels): string {
  const summary = firstSentence(firstParagraph(plainText(comment.description)))
  const fallback = labels.pageDescription ?? englishApiLabels.pageDescription
  return truncate(summary === "" ? (fallback?.(name) ?? name) : summary)
}

/** The description of the API index page, in the page's language. */
export function apiIndexDescription(labels: ApiLabels): string {
  return truncate(labels.indexDescription ?? englishApiLabels.indexDescription ?? "")
}

/**
 * The text a reader sees, as search and `llms.txt` read pages: without Markdown syntax, inline
 * HTML, or code blocks, fenced or indented. Paragraphs stay separated by a blank line.
 */
function plainText(markdown: string): string {
  const linked = markdown.replaceAll(LINK_TAG, (_match, body: string) => {
    const value = body.trim()
    const separator = value.search(/[|\s]/u)
    if (separator < 0) return `\`${value}\``
    return value.slice(separator).replace(/^[|\s]+/u, "") || `\`${value.slice(0, separator)}\``
  })
  return prepareDocument(linked, { format: "md" }).extractText({ includeBlockCode: false }).text
}

function firstParagraph(text: string): string {
  const paragraph = text.split(/\n[ \t]*\n/u).find((block) => block.trim() !== "") ?? ""
  return paragraph.replaceAll(/\s+/gu, " ").trim()
}

/** Up to the first sentence end: `.`, `!`, or `?` before a space, unless it ends "e.g." or "etc.". */
function firstSentence(text: string): string {
  for (const end of text.matchAll(/[.!?]+["'”’)\]]*(?=\s|$)/gu)) {
    const before = /(?:^|[^\p{L}.])((?:\p{L}\.?)*\p{L})\.$/u.exec(text.slice(0, end.index + 1))
    if (end[0] === "." && before != null && ABBREVIATIONS.has(before[1].toLowerCase())) continue
    return text.slice(0, end.index + end[0].length)
  }
  return text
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
