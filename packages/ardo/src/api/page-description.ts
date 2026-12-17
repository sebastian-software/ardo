import type { ApiLabels } from "./labels"
import type { ApiComment } from "./types"

import { englishApiLabels } from "./labels"
import { LINK_TAG } from "./type-links"

/** Search result snippets show about this many characters of a description. */
const MAX_LENGTH = 160

/**
 * A page's meta description: the first sentence of the declaration's summary as plain text, or a
 * localized "API reference for" line when the source has no summary.
 */
export function apiPageDescription(name: string, comment: ApiComment, labels: ApiLabels): string {
  const summary = firstSentence(plainText(firstParagraph(comment.description)))
  if (summary !== "") return truncate(summary)
  return (labels.pageDescription ?? englishApiLabels.pageDescription)?.(name) ?? name
}

function firstParagraph(text: string): string {
  // Code samples never summarize a declaration; skip to the first prose paragraph.
  const prose = text.replaceAll(/^(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1[^\n]*$/gmu, "")
  return (
    prose
      .split(/\n[ \t]*\n/u)
      .map((paragraph) => paragraph.trim())
      .find(Boolean) ?? ""
  )
}

function plainText(text: string): string {
  return (
    text
      .replaceAll(LINK_TAG, (_match, body: string) => {
        const value = body.trim()
        const separator = value.search(/[|\s]/u)
        if (separator < 0) return value
        return value.slice(separator).replace(/^[|\s]+/u, "") || value.slice(0, separator)
      })
      // Markdown images and links keep their text; inline code keeps its content.
      .replaceAll(/!?\[([^\]]*)\]\([^)]*\)/gu, "$1")
      .replaceAll(/(`+)([^`]*?)\1/gu, "$2")
      .replaceAll(/(\*\*|__)(\S(?:.*?\S)?)\1/gu, "$2")
      .replaceAll(/\s+/gu, " ")
      .trim()
  )
}

/** Up to the first full stop that ends a sentence; "e.g. this" and "v1.2" do not end one. */
function firstSentence(text: string): string {
  const end = /[.!?](?=\s+[\p{Lu}\p{N}"'“‘(`]|$)/u.exec(text)
  return end == null ? text : text.slice(0, end.index + 1)
}

function truncate(text: string): string {
  if (text.length <= MAX_LENGTH) return text
  const cut = text.slice(0, MAX_LENGTH - 1)
  const space = cut.lastIndexOf(" ")
  return `${(space > MAX_LENGTH / 2 ? cut.slice(0, space) : cut).replace(/[\s,;:.]+$/u, "")}…`
}
