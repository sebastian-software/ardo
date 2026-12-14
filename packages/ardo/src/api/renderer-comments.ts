/** JSDoc comments and property tables in generated API pages. */
import type { ApiLabels } from "./labels"
import type { ApiComment, ApiProperty } from "./types"

import { getTag } from "./comments"
import {
  type ApiRenderContext,
  codeBlock,
  escapeTags,
  inlineCode,
  type Links,
  memberTable,
  typeCode,
} from "./renderer-markdown"
import { LINK_TAG } from "./type-links"

/** Sections directly under the page title are `##`; under a signature or method, `###`. */
export type SectionHeading = "##" | "###"

/** Deprecation note, description, and remarks. */
export function renderDescription(
  comment: ApiComment,
  { links, labels }: ApiRenderContext
): string[] {
  const lines: string[] = []
  const deprecated = getTag(comment, "deprecated")
  if (deprecated != null)
    lines.push(`> **${labels.deprecatedNote}** ${renderLinks(deprecated, links)}`, "")
  if (comment.description !== "") lines.push(renderLinks(comment.description, links), "")
  const remarks = getTag(comment, "remarks")
  if (remarks != null) lines.push(renderLinks(remarks, links), "")
  const since = getTag(comment, "since")
  if (since != null && since !== "") lines.push(labels.addedIn(escapeTags(since)), "")
  return lines
}

/** Thrown errors, examples, and related references, after the reference sections. */
export function renderSections(
  comment: ApiComment,
  { links, labels }: ApiRenderContext,
  heading: SectionHeading
): string[] {
  const lines: string[] = []
  const throws = tagTexts(comment, "throws")
  if (throws.length > 0)
    lines.push(
      `${heading} ${labels.throws}`,
      "",
      ...throws.map((text) => `- ${renderThrows(text, links)}`),
      ""
    )
  for (const example of tagTexts(comment, "example"))
    lines.push(`${heading} ${labels.example}`, "", exampleCode(example), "")
  const see = tagTexts(comment, "see")
  if (see.length > 0)
    lines.push(
      `${heading} ${labels.seeAlso}`,
      "",
      ...see.map((text) => `- ${renderSee(text, links)}`),
      ""
    )
  return lines
}

function tagTexts(comment: ApiComment, name: string): string[] {
  return comment.tags.filter((tag) => tag.name === name && tag.text !== "").map((tag) => tag.text)
}

function exampleCode(text: string): string {
  return text.includes("```") || text.includes("~~~") ? text : codeBlock(text)
}

/** `{TypeError} When the input is empty.` names the error type as code. */
function renderThrows(text: string, links: Links): string {
  const match = /^\{([^}@][^}]*)\}\s*/u.exec(text)
  const prose = renderLinks(oneLine(match == null ? text : text.slice(match[0].length)), links)
  if (match == null) return prose
  const type = typeCode(match[1].trim(), links)
  return prose === "" ? type : `${type}: ${prose}`
}

/** `{@link Options}`, a bare documented name, a URL, or prose. */
function renderSee(text: string, links: Links): string {
  const value = oneLine(text)
  const url = links.get(value)
  if (url != null) return `[${inlineCode(value)}](${url})`
  if (/^https?:\/\/\S+$/u.test(value)) return `<${value}>`
  if (/^[\p{L}_$][\p{L}\p{N}_$.#]*$/u.test(value)) return inlineCode(value)
  return renderLinks(value, links)
}

function oneLine(text: string): string {
  return text.replaceAll(/\s*\n\s*/gu, " ").trim()
}

export function renderComment(
  comment: ApiComment,
  context: ApiRenderContext,
  heading: SectionHeading
): string[] {
  return [...renderDescription(comment, context), ...renderSections(comment, context, heading)]
}
export function propertyTable(
  properties: ApiProperty[],
  { links, labels }: ApiRenderContext
): string[] {
  return memberTable(
    properties.map((property) => [
      inlineCode(property.name),
      typeCode(property.type, links),
      property.optional ? labels.no : labels.yes,
      renderLinks(propertyDescription(property, labels), links),
    ]),
    labels
  )
}

function propertyDescription(property: ApiProperty, labels: ApiLabels): string {
  const defaultValue =
    getTag(property.comment, "defaultValue") ?? getTag(property.comment, "default")
  const deprecated = getTag(property.comment, "deprecated")
  const since = getTag(property.comment, "since")
  const see = tagTexts(property.comment, "see")
  return [
    property.readonly ? labels.readonly : "",
    property.static ? labels.static : "",
    property.abstract === true ? labels.abstract : "",
    withoutFences(property.comment.description).prose,
    defaultValue == null ? "" : labels.defaultValue(inlineCode(defaultValue)),
    deprecated == null ? "" : labels.deprecated(deprecated),
    since == null || since === "" ? "" : labels.addedIn(since),
    see.length === 0 ? "" : labels.see(see.map((text) => oneLine(text)).join(", ")),
  ]
    .filter(Boolean)
    .join(" ")
}

/**
 * A table cell holds one line of prose. A property's `@example` and fenced
 * code in its description follow the table instead.
 */
export function propertyExamples(properties: ApiProperty[], labels: ApiLabels): string[] {
  const lines: string[] = []
  for (const property of properties) {
    const examples = [
      ...withoutFences(property.comment.description).fences,
      ...tagTexts(property.comment, "example").map((text) => exampleCode(text)),
    ]
    if (examples.length === 0) continue
    lines.push(`### ${labels.propertyExample(inlineCode(property.name))}`, "")
    for (const example of examples) lines.push(example, "")
  }
  return lines
}

function withoutFences(text: string): { prose: string; fences: string[] } {
  const fences: string[] = []
  const prose = text.replaceAll(/^(```|~~~)[^\n]*\n[\s\S]*?^\1[^\S\n]*$/gmu, (fence) => {
    fences.push(fence)
    return ""
  })
  return { prose: prose.replaceAll(/\n{3,}/gu, "\n\n").trim(), fences }
}

export function renderLinks(text: string, links: Links): string {
  return escapeTags(text).replaceAll(LINK_TAG, (_match, body: string) => {
    const value = body.trim()
    const separator = value.search(/[|\s]/u)
    const target = separator < 0 ? value : value.slice(0, separator)
    const label = separator < 0 ? target : value.slice(separator).replace(/^[|\s]+/u, "")
    const url = links.get(target) ?? (/^https?:\/\//u.test(target) ? target : undefined)
    return url == null ? inlineCode(label || target) : `[${label || target}](${url})`
  })
}
