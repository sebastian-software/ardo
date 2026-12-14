/** Markdown building blocks for generated API pages. */
import type { ApiLabels } from "./labels"

/** Page URL of each documented name, as resolved from the page being rendered. */
export type Links = { get: (name: string) => string | undefined }

export type ApiRenderContext = { labels: ApiLabels; links: Links }

/** Qualified names and the capitalized bare names used for types. */
export const TYPE_NAME = /(?<![\w$."'`])(?:[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)+|[A-Z][\w$]*)/gu

export function typeNames(name: string): string[] {
  const head = name.split(".")[0]
  return head !== name && /^[A-Z]/u.test(head) ? [name, head] : [name]
}

/** Name, type, required and description rows; drops the description column when every cell is empty. */
export function memberTable(rows: string[][], labels: ApiLabels): string[] {
  const described = rows.some((row) => row[3] !== "")
  const headers = [labels.name, labels.memberType, labels.required]
  if (described) headers.push(labels.description)
  return [
    tableRow(headers.map((value) => cell(value))),
    tableRow(headers.map(() => "---")),
    ...rows.map((row) => tableRow(row.slice(0, headers.length).map((value) => cell(value)))),
  ]
}

function tableRow(cells: string[]): string {
  return `| ${cells.join(" | ")} |`
}

/**
 * JSDoc prose that mentions a tag, such as "renders a <div>", would become JSX
 * in the generated page and break the build. Outside code, `<` before a tag
 * name becomes an entity, so the text still reads `<div>`. Autolinks stay.
 */
export function escapeTags(text: string): string {
  return text
    .split(/(```[\s\S]*?```|`[^`\n]*`)/u)
    .map((part, index) =>
      index % 2 === 1 ? part : part.replaceAll(/<(?=[!/A-Za-z])(?!https?:|mailto:)/gu, "&lt;")
    )
    .join("")
}

/**
 * A type for a table cell or a returns line: on one line, without the
 * `import("…")` qualifiers of emitted declarations, and with every
 * documented type name linked to its page.
 */
export function typeCode(type: string, links: Links): string {
  const text = compactType(type)
  const segments: string[] = []
  let last = 0
  for (const match of text.matchAll(TYPE_NAME)) {
    const target = resolveTypeLink(match[0], links)
    if (target == null) continue
    segments.push(...codeSegment(text.slice(last, match.index)))
    segments.push(`[${inlineCode(target.name)}](${target.url})`)
    last = match.index + target.name.length
  }
  if (last === 0) return inlineCode(text)
  segments.push(...codeSegment(text.slice(last)))
  return segments.join("")
}

function resolveTypeLink(
  reference: string,
  links: Links
): { name: string; url: string } | undefined {
  for (const name of typeNames(reference)) {
    const url = links.get(name)
    if (url != null) return { url, name }
  }
  return undefined
}

/** Code for the text between links, keeping the spaces around it outside the code span. */
function codeSegment(value: string): string[] {
  if (value === "") return []
  const core = value.trim()
  if (core === "") return [" "]
  return [`${/^\s/u.test(value) ? " " : ""}${inlineCode(core)}${/\s$/u.test(value) ? " " : ""}`]
}

function compactType(type: string): string {
  return displayCode(type)
    .replaceAll(/\/\*[\s\S]*?\*\//gu, " ")
    .replaceAll(/\s+/gu, " ")
    .replaceAll(/;\s*\}/gu, " }")
    .trim()
}

/** Emitted declarations qualify imported types as `import("react").JSX.Element`. */
export function displayCode(value: string): string {
  return value.replaceAll(/import\(\s*["'][^"']+["']\s*\)\./gu, "")
}

function cell(value: string): string {
  return value.replaceAll("|", "\\|").replaceAll(/\r?\n/gu, "<br />")
}

export function inlineCode(value: string): string {
  const fence = "`".repeat(
    Math.max(0, ...[...value.matchAll(/`+/gu)].map((match) => match[0].length)) + 1
  )
  return `${fence} ${value} ${fence}`
}

export function codeBlock(value: string, language = "ts"): string {
  const fence = "`".repeat(
    Math.max(2, ...[...value.matchAll(/`+/gu)].map((match) => match[0].length)) + 1
  )
  return `${fence}${language}\n${value}\n${fence}`
}
