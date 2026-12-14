import type { MarkdownProjectionDiagnostic } from "ferromark"

import { outdent } from "../shared/outdent"
import { scanJsxOpeningTag } from "./codeblock-scan"
import { decodeEscapedString, readJsxStringLiteral } from "./jsx-string"

type Span = Pick<MarkdownProjectionDiagnostic, "code" | "end" | "start"> & { children: Span[] }
type Projection = (element: MdxElement) => string | undefined

export type MdxElement = {
  name: string
  prop: (name: string) => string | null
  hasProp: (name: string) => boolean
  booleanProp: (name: string) => boolean
  rawProp: (name: string) => string | undefined
  body: () => string
  rawBody: string
  children: () => MdxElement[]
  literalChild: () => string | null
}

/** Use Ferromark's spans to project JSX without reparsing Markdown or reading code samples as tags. */
export function projectMdxElements(
  content: string,
  diagnostics: readonly MarkdownProjectionDiagnostic[],
  project: Projection
): string {
  const bytes = Buffer.from(content)
  const text = (start: number, end: number) => bytes.toString("utf8", start, end)

  const render = (
    { start, end }: { start: number; end: number },
    spans: Span[],
    keepExpressions = false
  ): string => {
    let cursor = start
    const parts: string[] = []
    for (const span of spans) {
      parts.push(text(cursor, span.start), renderSpan(span, keepExpressions))
      cursor = span.end
    }
    parts.push(text(cursor, end))
    return parts.join("")
  }

  const elementOf = (span: Span): MdxElement | undefined => {
    const tag = parseTag(text(span.start, span.end))
    if (tag == null || !isElementSpan(span)) return undefined
    const body = () => {
      const start = span.start + Buffer.byteLength(tag.open)
      const end = start + Buffer.byteLength(tag.body)
      return outdent(render({ start, end }, span.children))
    }
    const props = readProps(tag.props)
    return {
      name: tag.name,
      prop: (name) => readJsxStringLiteral(props.get(name)),
      hasProp: (name) => props.has(name),
      booleanProp: (name) => /^(?:|\{\s*true\s*\})$/u.test(props.get(name) ?? "false"),
      rawProp: (name) => props.get(name),
      body,
      rawBody: tag.body,
      children: () =>
        span.children.flatMap((child) => {
          const element = elementOf(child)
          return element == null ? [] : [element]
        }),
      literalChild: () => literalChild(tag.body),
    }
  }

  const renderSpan = (span: Span, keepExpressions: boolean): string => {
    const raw = text(span.start, span.end)
    if (!isElementSpan(span))
      return span.code === "expression-omitted" && keepExpressions ? raw : ""
    const tag = parseTag(raw)
    const element = elementOf(span)
    if (tag == null || element == null) return raw
    const projected = project(element)
    if (projected === undefined) {
      if (span.children.length === 0) return raw
      const start = span.start + Buffer.byteLength(tag.open)
      const end = start + Buffer.byteLength(tag.body)
      const body = render({ start, end }, span.children, true)
      // Let Markdown inside a retained component render as Markdown.
      return tag.flow
        ? `${tag.open}\n\n${indent(outdent(body), tag.indentation)}\n\n${tag.close}`
        : `${tag.open}${body}${tag.close}`
    }
    if (!tag.flow) return projected
    return projected === ""
      ? ""
      : `${indent(projected, tag.indentation)}${tag.newline}${tag.newline}`
  }

  return render({ start: 0, end: bytes.length }, nestedSpans(diagnostics))
}

function isElementSpan({ code }: Span): boolean {
  return (
    code === "jsx-wrapper-unwrapped" ||
    code === "self-closing-element-omitted" ||
    code === "unsupported-jsx-omitted"
  )
}

function nestedSpans(diagnostics: readonly MarkdownProjectionDiagnostic[]): Span[] {
  const roots: Span[] = []
  const stack: Span[] = []
  for (const diagnostic of [...diagnostics].sort((a, b) => a.start - b.start || b.end - a.end)) {
    while (diagnostic.start >= (stack.at(-1)?.end ?? Infinity)) stack.pop()
    const parent = stack.at(-1)
    if (parent != null && (!isElementSpan(parent) || diagnostic.end > parent.end)) continue
    const span: Span = { ...diagnostic, children: [] }
    const siblings = parent?.children ?? roots
    siblings.push(span)
    stack.push(span)
  }
  return roots
}

function parseTag(raw: string) {
  const head = /^([ \t]*)<([\w.$:-]*)(?=[\s/>])/u.exec(raw)
  if (head == null) return
  const opening = scanJsxOpeningTag(raw, head[0].length)
  if (opening == null) return
  const name = head[2]
  const closeStart = opening.isSelfClosing ? opening.end : raw.lastIndexOf(`</${name}`)
  if (closeStart < opening.end) return
  const newline = /\r?\n$/u.exec(raw)?.[0] ?? ""
  return {
    name,
    props: opening.props,
    open: raw.slice(0, opening.end),
    body: raw.slice(opening.end, closeStart),
    close: raw.slice(closeStart),
    flow: newline !== "",
    indentation: head[1],
    newline,
  }
}

function readProps(source: string): Map<string, string> {
  const props = new Map<string, string>()
  let cursor = skipSpace(source, 0)
  while (cursor < source.length) {
    if (source[cursor] === "{") {
      cursor = skipSpace(source, expressionEnd(source, cursor))
      continue
    }
    const attribute = readAttribute(source, cursor)
    if (attribute == null) break
    props.set(attribute.name, attribute.value)
    cursor = skipSpace(source, attribute.end)
  }
  return props
}

function readAttribute(source: string, start: number) {
  const name = /^[\w:-]+\s*/u.exec(source.slice(start))
  if (name == null) return
  const offset = start + name[0].length
  if (source[offset] !== "=") return { name: name[0].trimEnd(), value: "", end: offset }
  const valueStart = skipSpace(source, offset + 1)
  const end = expressionEnd(source, valueStart)
  return { name: name[0].trimEnd(), value: source.slice(valueStart, end), end }
}

function skipSpace(source: string, start: number): number {
  while (/\s/u.test(source[start] ?? "")) start++
  return start
}

/** JSX attributes are quoted strings or brace-delimited expressions. Read their boundaries only. */
function expressionEnd(source: string, start: number): number {
  const quote = source[start]
  if (quote === '"' || quote === "'") return stringEnd(source, start, quote)
  let depth = 1
  for (let index = start + 1; index < source.length; index++) {
    const character = source[index]
    if (character === '"' || character === "'" || character === "`") {
      index = stringEnd(source, index, character) - 1
    } else if (character === "{") {
      depth++
    } else if (character === "}" && --depth === 0) {
      return index + 1
    }
  }
  return source.length
}

function stringEnd(source: string, start: number, quote: string): number {
  for (let index = start + 1; index < source.length; index++) {
    if (source[index] === "\\") index++
    else if (source[index] === quote) return index + 1
  }
  return source.length
}

function literalChild(body: string): string | null {
  const trimmed = body.trim()
  const template = /^\{\s*`((?:[^`\\]|\\.)*)`\s*\}$/su.exec(trimmed)
  if (template != null && !/(?<!\\)\$\{/u.test(template[1])) return decodeEscapedString(template[1])
  return readJsxStringLiteral(trimmed)
}

function indent(text: string, prefix: string): string {
  return text
    .split("\n")
    .map((line) => (line === "" ? "" : prefix + line))
    .join("\n")
}
