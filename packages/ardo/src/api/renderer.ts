import { isDeepStrictEqual } from "node:util"

import type { ApiDeclaration, ApiProperty, ApiSignature } from "./types"

import { getTag } from "./comments"
import {
  propertyExamples,
  propertyTable,
  renderComment,
  renderDescription,
  renderLinks,
  renderSections,
  type SectionHeading,
} from "./renderer-comments"
import {
  type ApiRenderContext,
  codeBlock,
  displayCode,
  inlineCode,
  memberTable,
  typeCode,
} from "./renderer-markdown"
import { accessibleDeclaration, fullApiName, sameNamespace, selectDeclaration } from "./type-links"

/** A JSX usage line longer than this breaks its props onto separate lines. */
const USAGE_LINE_LENGTH = 80

/** A page a name can link to, and the declaration it documents. */
export type LinkTarget = { url: string; declaration: ApiDeclaration }

/**
 * `ButtonProps` adds nothing to the page of `Button` when that page already
 * lists every prop. Such props types get no page of their own; links to them
 * lead to the component's props.
 */
export function foldedPropsTypes(items: ApiDeclaration[]): Map<ApiDeclaration, ApiDeclaration> {
  const components = new Map<string, Array<{ declaration: ApiDeclaration }>>()
  for (const item of items.filter((candidate) => candidate.kind === "component"))
    components.set(item.name, [...(components.get(item.name) ?? []), { declaration: item }])
  const folded = new Map<ApiDeclaration, ApiDeclaration>()
  for (const item of items) {
    if ((item.kind !== "type" && item.kind !== "interface") || !item.name.endsWith("Props"))
      continue
    const component = selectDeclaration(
      components
        .get(item.name.slice(0, -"Props".length))
        ?.filter(({ declaration }) => sameNamespace(declaration, item)) ?? [],
      item
    )?.declaration
    if (component == null || !component.propertiesComplete) continue
    if (component.signatures.at(0)?.parameters.at(0)?.type !== item.name) continue
    folded.set(item, component)
  }
  return folded
}

/** Reuse a standalone props table for component families such as an icon set.
 * Keep inline tables when a component specializes the type or supplies its own comments. */
export function sharedPropsTables(
  items: ApiDeclaration[],
  targets: Map<string, LinkTarget[]>,
  propsId: string
) {
  const groups = new Map<ApiDeclaration, ApiDeclaration[]>()
  for (const item of items) {
    if (item.kind !== "component" || !item.propertiesComplete || item.properties.length === 0)
      continue
    const name = item.signatures[0]?.parameters[0]?.type
    if (!name) continue
    const target = accessibleDeclaration(targets.get(name) ?? [], item, name)
    if (!target || target.url.endsWith(`#${propsId}`)) continue
    const props = target.declaration
    if (!props.propertiesComplete || !isDeepStrictEqual(item.properties, props.properties)) continue
    const group = groups.get(props)
    if (group) group.push(item)
    else groups.set(props, [item])
  }
  return new Set([...groups.values()].filter((group) => group.length > 1).flat())
}

/**
 * A component reads like React: how to import and write it, then its props.
 * Its function signature and return type say nothing a reader needs.
 */
export function renderComponent(
  item: ApiDeclaration,
  context: ApiRenderContext,
  options: { sharedProps: boolean; ownPropsUrl: string }
): string[] {
  const { labels, links } = context
  const properties = item.properties.filter((property) => property.kind === "property")
  const lines = [
    `# ${fullApiName(item)}`,
    "",
    ...renderDescription(item.comment, context),
    codeBlock(withImport(item, componentUsage(fullApiName(item), properties)), "tsx"),
    "",
  ]
  if (options.sharedProps) lines.push(`## ${labels.props}`, "")
  else if (properties.length > 0)
    lines.push(
      `## ${labels.props}`,
      "",
      ...propertyTable(properties, context),
      "",
      ...propertyExamples(properties, labels)
    )
  const propsType = item.signatures.at(0)?.parameters.at(0)?.type
  if (propsType != null && propsType !== "")
    lines.push(
      // A props type folded into this page links back to it; name it plainly instead.
      labels.propsType(
        links.get(propsType) === options.ownPropsUrl
          ? inlineCode(propsType)
          : typeCode(propsType, links)
      ),
      ""
    )
  else if (item.signatures.length > 0 && properties.length === 0) lines.push(labels.noProps, "")
  if (!item.propertiesComplete) lines.push(`> ${labels.incompleteProps}`, "")
  lines.push(...renderSections(item.comment, context, "##"))
  return lines
}

export function renderDeclaration(item: ApiDeclaration, context: ApiRenderContext): string[] {
  const { labels } = context
  const lines = [
    `# ${fullApiName(item)}`,
    "",
    ...renderDescription(item.comment, context),
    ...declarationCode(item),
  ]
  if (item.literalChoices != null)
    lines.push(`## ${labels.values}`, "", codeBlock(item.literalChoices.join(" | ") || "never"), "")
  appendCallSignatures(lines, item, context)
  const properties = item.properties.filter((property) => property.kind === "property")
  if (properties.length > 0)
    lines.push(
      `## ${labels.properties}`,
      "",
      ...propertyTable(properties, context),
      "",
      ...propertyExamples(properties, labels)
    )
  if (!item.propertiesComplete) lines.push(`> ${labels.incompleteProperties}`, "")
  appendIndexSignatures(lines, item, context)
  appendMethods(lines, item, context)
  lines.push(...renderSections(item.comment, context, "##"))
  return lines
}

/** `<Name required={…}>{children}</Name>`, with only the props a reader must pass. */
function componentUsage(name: string, properties: ApiProperty[]): string {
  const required = properties
    .filter((property) => !property.optional && property.name !== "children")
    .map((property) => `${property.name}={…}`)
  const hasChildren = properties.some((property) => property.name === "children")
  const close = hasChildren ? `>{children}</${name}>` : " />"
  const inline = `<${[name, ...required].join(" ")}${close}`
  if (inline.length <= USAGE_LINE_LENGTH || required.length === 0) return inline
  const props = required.map((prop) => `  ${prop}`).join("\n")
  return hasChildren ? `<${name}\n${props}\n>\n  {children}\n</${name}>` : `<${name}\n${props}\n/>`
}

export function importStatement(item: ApiDeclaration): string | undefined {
  if (item.importPath == null) return undefined
  const typeOnly = item.kind === "type" || item.kind === "interface"
  const binding = item.namespace?.[0] ?? item.name
  const imported =
    item.namespace == null && item.exportName === "default" ? binding : `{ ${binding} }`
  return `import ${typeOnly ? "type " : ""}${imported} from "${item.importPath}"`
}

function withImport(item: ApiDeclaration, code: string): string {
  const statement = importStatement(item)
  return statement == null ? code : `${statement}\n\n${code}`
}

function declarationCode(item: ApiDeclaration): string[] {
  const signature = displayCode(item.signature)
  const statement = importStatement(item)
  if (item.namespace == null || statement == null)
    return [codeBlock(withImport(item, signature)), ""]
  const importCode =
    item.kind === "type" || item.kind === "interface"
      ? statement
      : `${statement}\n\n${fullApiName(item)}`
  return [codeBlock(importCode), "", codeBlock(signature), ""]
}

function appendCallSignatures(
  lines: string[],
  item: ApiDeclaration,
  context: ApiRenderContext
): void {
  const typeCall = item.kind === "type" || item.kind === "interface"
  // A single function signature has no heading of its own, so its sections sit under the title.
  const nested = item.signatures.length > 1 || typeCall
  const heading: SectionHeading = nested ? "###" : "##"
  for (const signature of item.signatures) {
    if (item.signatures.length > 1) lines.push(`## ${context.labels.overload}`, "")
    else if (typeCall) lines.push(`## ${context.labels.callSignature}`, "")
    if (signature.comment.description !== item.comment.description)
      lines.push(...renderComment(signature.comment, context, heading))
    if (nested) lines.push(codeBlock(displayCode(signature.text)), "")
    lines.push(...renderSignature(signature, context, heading))
  }
}

function appendIndexSignatures(
  lines: string[],
  item: ApiDeclaration,
  context: ApiRenderContext
): void {
  const indexes = item.properties.filter((property) => property.kind === "index")
  if (indexes.length === 0) return
  lines.push(`## ${context.labels.indexSignatures}`, "")
  for (const index of indexes)
    lines.push(
      ...renderComment(index.comment, context, "###"),
      codeBlock(displayCode(`${index.readonly ? "readonly " : ""}${index.name}: ${index.type};`)),
      ""
    )
}

function appendMethods(lines: string[], item: ApiDeclaration, context: ApiRenderContext): void {
  for (const method of item.properties.filter(
    (property) => property.kind === "method" || property.kind === "constructor"
  )) {
    lines.push(`## ${methodHeading(method)}`, "", ...renderComment(method.comment, context, "###"))
    for (const signature of method.signatures)
      lines.push(
        codeBlock(displayCode(signature.text)),
        "",
        ...renderSignature(signature, context, "###")
      )
  }
}

/**
 * `static create`, `abstract render`, or `close?`. Static and instance methods
 * of the same name get distinct headings and anchors.
 */
function methodHeading(method: ApiProperty): string {
  const modifiers = `${method.static ? "static " : ""}${method.abstract === true ? "abstract " : ""}`
  const optional = method.kind === "method" && method.optional ? "?" : ""
  // A computed key such as `[Symbol.iterator]` must not read as a Markdown link.
  return `${modifiers}${method.name.replaceAll(/[[\]]/gu, "\\$&")}${optional}`
}

function renderSignature(
  signature: ApiSignature,
  { links, labels }: ApiRenderContext,
  heading: SectionHeading
): string[] {
  const lines: string[] = []
  if (signature.parameters.length > 0) {
    const rows = signature.parameters.map((parameter) => [
      inlineCode(`${parameter.rest ? "..." : ""}${parameter.name}`),
      typeCode(parameter.type, links),
      parameter.optional || parameter.rest ? labels.no : labels.yes,
      renderLinks(parameter.description, links),
    ])
    lines.push(`${heading} ${labels.parameters}`, "", ...memberTable(rows, labels), "")
  }
  if (signature.returnType !== "")
    lines.push(
      `${heading} ${labels.returns}`,
      "",
      typeCode(signature.returnType, links),
      "",
      renderLinks(
        getTag(signature.comment, "returns") ?? getTag(signature.comment, "return") ?? "",
        links
      ),
      ""
    )
  return lines
}
