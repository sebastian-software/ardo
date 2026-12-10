import type {
  Class,
  ClassElement,
  Expression,
  MethodDefinition,
  PropertyKey,
  TSIndexSignature,
  TSMethodSignature,
  TSSignature,
} from "oxc-parser"

import type { DeclarationReader } from "./declaration-project"
import type { TypeContext } from "./source"
import type { ApiProperty } from "./types"

import { isInternal, readComment } from "./comments"
import { readSignature } from "./signatures"
import { annotationOf, formatType } from "./source"

export type Properties = { items: ApiProperty[]; complete: boolean }

export function recordMember(name: string, type: string, kind: "index" | "property"): ApiProperty {
  return {
    name,
    kind,
    type,
    optional: false,
    readonly: false,
    static: false,
    comment: { description: "", tags: [] },
    signatures: [],
  }
}

export function readMembers(
  members: TSSignature[],
  context: TypeContext,
  reader: DeclarationReader
): Properties {
  const items: ApiProperty[] = []
  const accessors = new Map<string, number>()
  let complete = true
  for (const member of members) {
    const read = readMember(member, context, reader)
    complete &&= read.complete
    const accessor = member.type === "TSMethodSignature" && member.kind !== "method"
    for (const property of read.items) appendMember(items, property, { accessors, accessor })
  }
  return mergeProperties([{ items, complete }], "overloads")
}

function readMember(
  member: TSSignature,
  context: TypeContext,
  reader: DeclarationReader
): Properties {
  const comment = readComment(context.module.source, context.module.comments, member.start)
  if (isInternal(comment)) return { items: [], complete: true }
  if (member.type === "TSCallSignatureDeclaration") return { items: [], complete: true }
  if (member.type === "TSIndexSignature")
    return { items: [readIndexSignature(member, context, comment)], complete: true }
  if (member.type !== "TSPropertySignature" && member.type !== "TSMethodSignature") {
    reader.report(
      context.module,
      `Member ${member.type} is preserved in the declaration but not expanded.`
    )
    return { items: [], complete: false }
  }
  const name = memberName(member.key, member.computed, context)
  if (member.type === "TSMethodSignature" && member.kind !== "method")
    return { items: [readAccessorSignature(member, context, { name, comment })], complete: true }
  const signatures =
    member.type === "TSMethodSignature"
      ? [readSignature(member, context, { name: member.optional ? `${name}?` : name, comment })]
      : []
  const annotation = annotationOf(member)
  const type =
    signatures.at(0)?.text ??
    (annotation == null ? "/* type not declared */" : formatType(annotation, context))
  return {
    items: [
      {
        name,
        kind: signatures.length === 0 ? "property" : "method",
        type,
        optional: member.optional,
        readonly: member.readonly,
        static: false,
        comment,
        signatures,
      },
    ],
    complete: true,
  }
}

/** An interface accessor reads like a property: its getter's type, or its setter's value. */
function readAccessorSignature(
  member: TSMethodSignature,
  context: TypeContext,
  metadata: { name: string; comment: ApiProperty["comment"] }
): ApiProperty {
  const signature = readSignature(member, context, metadata)
  const type = member.kind === "get" ? signature.returnType : signature.parameters.at(0)?.type
  return {
    ...recordMember(metadata.name, type || "/* type not declared */", "property"),
    readonly: member.kind === "get",
    comment: metadata.comment,
  }
}

/** A computed key such as `[Symbol.iterator]` keeps its brackets; a quoted key reads as its text. */
function memberName(key: PropertyKey, computed: boolean, context: TypeContext): string {
  if (key.type === "Literal") return String(key.value)
  const name = formatType(key, context)
  return computed ? `[${name}]` : name
}

export function readClassMembers(node: Class, context: TypeContext): Properties {
  const items: ApiProperty[] = []
  const accessors = new Map<string, number>()
  for (const member of node.body.body) {
    if (member.type === "StaticBlock") continue
    if (member.type === "TSIndexSignature") {
      const comment = readComment(context.module.source, context.module.comments, member.start)
      if (!isInternal(comment)) items.push(readIndexSignature(member, context, comment))
      continue
    }
    const property = readClassMember(member, context)
    if (property != null)
      appendMember(items, property, {
        accessors,
        accessor: isAccessor(member),
      })
  }
  return mergeProperties([{ items, complete: true }], "overloads")
}

function readIndexSignature(
  member: TSIndexSignature,
  context: TypeContext,
  comment: ApiProperty["comment"]
): ApiProperty {
  const annotation = annotationOf(member)
  return {
    name: `[${member.parameters.map((parameter) => formatType(parameter, context)).join(", ")}]`,
    kind: "index",
    type: annotation == null ? "/* type not declared */" : formatType(annotation, context),
    optional: false,
    readonly: member.readonly,
    static: member.static,
    comment,
    signatures: [],
  }
}

/** A getter and setter pair becomes one property, readonly when there is no setter. */
function appendMember(
  items: ApiProperty[],
  property: ApiProperty,
  options: { accessors: Map<string, number>; accessor: boolean }
): void {
  const key = `${property.static}:${property.name}`
  const index = options.accessor ? options.accessors.get(key) : undefined
  if (index == null) {
    if (options.accessor) options.accessors.set(key, items.length)
    items.push(property)
    return
  }
  const previous = items[index]
  const getter = previous.readonly ? previous : property
  const setter = previous.readonly ? property : previous
  items[index] = {
    ...getter,
    readonly: previous.readonly && property.readonly,
    comment:
      getter.comment.description !== "" || getter.comment.tags.length > 0
        ? getter.comment
        : setter.comment,
  }
}

function readClassMember(
  member: Exclude<ClassElement, { type: "StaticBlock" | "TSIndexSignature" }>,
  context: TypeContext
): ApiProperty | undefined {
  const comment = readComment(context.module.source, context.module.comments, member.start)
  if (
    isInternal(comment) ||
    member.accessibility === "private" ||
    member.accessibility === "protected" ||
    member.key.type === "PrivateIdentifier"
  )
    return undefined
  const name = member.computed
    ? memberName(member.key, true, context)
    : formatType(member.key, context)
  if (isMethod(member)) return readClassMethod(member, context, { name, comment })
  const annotation = annotationOf(member)
  return {
    name,
    ...(member.type === "TSAbstractPropertyDefinition" ? { abstract: true } : {}),
    kind: "property",
    type:
      annotation == null
        ? literalPropertyType(member.value, context)
        : formatType(annotation, context),
    optional: member.optional ?? false,
    readonly: member.readonly ?? false,
    static: member.static,
    comment,
    signatures: [],
  }
}

function literalPropertyType(value: Expression | null, context: TypeContext): string {
  // Declaration emit retains literal initializers for readonly class properties.
  if (
    value?.type === "Literal" &&
    ["bigint", "boolean", "number", "string"].includes(typeof value.value)
  )
    return formatType(value, context)
  if (
    value?.type === "UnaryExpression" &&
    value.operator === "-" &&
    value.argument.type === "Literal"
  )
    return formatType(value, context)
  return "/* type not declared */"
}

function readClassMethod(
  member: MethodDefinition,
  context: TypeContext,
  metadata: { name: string; comment: ApiProperty["comment"] }
): ApiProperty {
  const abstract = member.type === "TSAbstractMethodDefinition"
  const modifiers = `${member.static ? "static " : ""}${abstract ? "abstract " : ""}`
  const signature = readSignature(member.value, context, {
    ...metadata,
    // Method signatures read as declared: `static create(): Store`, `close?(): void`.
    name:
      member.kind === "method"
        ? `${modifiers}${metadata.name}${member.optional === true ? "?" : ""}`
        : metadata.name,
  })
  const accessor = member.kind === "get" || member.kind === "set"
  const type =
    member.kind === "get"
      ? signature.returnType
      : member.kind === "set"
        ? (signature.parameters.at(0)?.type ?? "/* type not declared */")
        : signature.text
  return {
    ...metadata,
    ...(abstract ? { abstract: true } : {}),
    kind: member.kind === "constructor" ? "constructor" : accessor ? "property" : "method",
    type,
    optional: member.optional ?? false,
    readonly: member.kind === "get",
    static: member.static,
    signatures: accessor ? [] : [signature],
  }
}

function isMethod(member: ClassElement): member is MethodDefinition {
  return member.type === "MethodDefinition" || member.type === "TSAbstractMethodDefinition"
}

function isAccessor(member: ClassElement): boolean {
  return isMethod(member) && (member.kind === "get" || member.kind === "set")
}

export function mergeProperties(
  groups: Properties[],
  mode: "intersection" | "overloads" | "override" = "override"
): Properties {
  const merged = new Map<string, ApiProperty>()
  for (const group of groups) {
    for (const property of group.items) {
      const key = `${property.static}:${property.name}`
      merged.set(key, mergeProperty(merged.get(key), property, mode))
    }
  }
  return { items: [...merged.values()], complete: groups.every((group) => group.complete) }
}

function mergeProperty(
  previous: ApiProperty | undefined,
  property: ApiProperty,
  mode: "intersection" | "overloads" | "override"
): ApiProperty {
  if (previous == null) return property
  if (mode === "overloads" && previous.kind === "method" && property.kind === "method")
    return {
      ...property,
      comment:
        previous.comment.description !== "" || previous.comment.tags.length > 0
          ? previous.comment
          : property.comment,
      signatures: [...previous.signatures, ...property.signatures],
    }
  if (mode === "intersection")
    return {
      ...property,
      optional: previous.optional && property.optional,
      type:
        previous.type === property.type ? property.type : `(${previous.type}) & (${property.type})`,
    }
  return property
}
