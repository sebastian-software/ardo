import type { DeclarationRecord, ResolvedDeclaration } from "./declaration-project"
import type { Properties } from "./members"
import type { TypeContext, TypeValue } from "./source"
import type {
  ApiDeclaration,
  ApiSignature,
  DeclarationExtractionOptions,
  DeclarationProject,
} from "./types"

import { resolveCallables } from "./callables"
import { isInternal } from "./comments"
import { DeclarationReader } from "./declaration-project"
import { resolveLiteralChoices } from "./literal-choices"
import { TypeProperties } from "./properties"
import { readSignature } from "./signatures"
import { displayCode } from "./renderer-markdown"
import { annotationOf, formatType, parameterType } from "./source"
import { ambiguousReferences } from "./type-links"

/** Read public declarations without importing TypeDoc or the TypeScript compiler. */
export async function extractDeclarations(
  entryPoints: string[],
  options: DeclarationExtractionOptions = {}
): Promise<DeclarationProject> {
  if (entryPoints.length === 0)
    throw new Error("[ardo] At least one declaration entry point is required.")
  const reader = new DeclarationReader(options)
  await reader.loadLibraries()
  const extractor = new DeclarationExtractor(reader)
  const items: ApiDeclaration[] = []
  const added = new Set<string>()
  for (const [index, entryPoint] of entryPoints.entries()) {
    const entry = { file: entryPoint, importPath: options.importPaths?.[index] }
    items.push(...(await extractEntryPoint(entry, { reader, extractor, added })))
  }
  for (const diagnostic of ambiguousReferences(items)) reader.report(diagnostic, diagnostic.message)
  return { items, diagnostics: reader.diagnostics, files: [...reader.modules.keys()] }
}

async function extractEntryPoint(
  entry: { file: string; importPath?: string },
  state: { reader: DeclarationReader; extractor: DeclarationExtractor; added: Set<string> }
): Promise<ApiDeclaration[]> {
  const items: ApiDeclaration[] = []
  const module = await state.reader.read(entry.file)
  for (const [name, resolved] of await state.reader.exportsOf(module)) {
    // A declaration that several entry points export belongs to the first one.
    const key = `${resolved.module.id}:${resolved.name}:${name}`
    if (state.added.has(key)) continue
    state.added.add(key)
    const item = await state.extractor.extract(name, resolved, entry)
    if (item != null)
      items.push(entry.importPath == null ? item : { ...item, importPath: entry.importPath })
  }
  return items
}

class DeclarationExtractor {
  private readonly properties: TypeProperties
  constructor(private readonly reader: DeclarationReader) {
    this.properties = new TypeProperties(reader)
  }

  async extract(
    exportName: string,
    resolved: ResolvedDeclaration,
    entry: { file: string; importPath?: string }
  ): Promise<ApiDeclaration | undefined> {
    const records = resolved.records.filter((item) => !isInternal(item.comment))
    const record = records.at(0)
    if (record == null) return undefined
    const context: TypeContext = { module: record.module, bindings: new Map() }
    const comment =
      records.find((item) => item.comment.description.length > 0)?.comment ?? record.comment
    const callables: Awaited<ReturnType<typeof resolveCallables>> = []
    for (const item of records)
      callables.push(...(await resolveCallables(item, context, { reader: this.reader })))
    const unnamed =
      record.node.type === "TSTypeAliasDeclaration" || record.node.type === "TSInterfaceDeclaration"
    const { name, kind, signatures } = classify(
      record.node,
      declarationName(exportName, resolved, entry),
      (label) =>
        callables.map((item) =>
          readSignature(item.node, item.context, {
            name: unnamed ? "" : label,
            comment: item.comment,
          })
        )
    )
    if (kind == null) {
      this.reader.report(
        resolved.module,
        `Public declaration ${exportName} (${record.node.type}) is not supported.`
      )
      return undefined
    }
    const literalChoices =
      record.node.type === "TSTypeAliasDeclaration"
        ? await resolveLiteralChoices({ ...context, node: record.node.typeAnnotation }, this.reader)
        : undefined
    const properties =
      literalChoices == null
        ? await this.itemProperties({ ...resolved, records }, context, kind)
        : { items: [], complete: true }
    return {
      name,
      ...(exportName === name ? {} : { exportName }),
      kind,
      signature: declarationSignature(record.node, context, {
        name,
        signatures,
        variableKind: record.variableKind,
      }),
      comment,
      signatures,
      properties: properties.items,
      propertiesComplete: properties.complete,
      ...(literalChoices == null ? {} : { literalChoices }),
      source: {
        file: resolved.module.file,
        line: resolved.module.source.slice(0, record.node.start).split("\n").length,
      },
    }
  }

  private async itemProperties(
    resolved: ResolvedDeclaration,
    context: TypeContext,
    kind: ApiDeclaration["kind"]
  ): Promise<Properties> {
    const node = resolved.records.at(0)?.node
    if (node == null) return { items: [], complete: true }
    if (node.type === "TSTypeAliasDeclaration")
      return this.aliasProperties({ ...context, node: node.typeAnnotation })
    if (kind === "class" || kind === "interface")
      return this.properties.declaration(resolved, context)
    if (kind === "component") {
      const callables = await resolveCallables(resolved.records[0], context, {
        reader: this.reader,
      })
      const callable = callables.at(0)
      const parameter = callable?.node.params.at(0)
      const annotation = parameter == null ? undefined : parameterType(parameter)
      if (callable != null && annotation != null)
        return this.properties.of({ ...callable.context, node: annotation })
    }
    return { items: [], complete: true }
  }

  private async aliasProperties(value: TypeValue): Promise<Properties> {
    // A union is already documented by its alternatives in the declaration.
    // Components still request property expansion and report union limitations.
    if (value.node.type === "TSUnionType") return { items: [], complete: true }
    return this.properties.of(value)
  }
}

/** A default export reads under its local name; an anonymous one under its entry point's. */
function declarationName(
  exportName: string,
  resolved: ResolvedDeclaration,
  entry: { file: string; importPath?: string }
): { name: string; anonymous: boolean } {
  if (exportName !== "default") return { name: exportName, anonymous: false }
  if (!["default", "_default"].includes(resolved.name))
    return { name: resolved.name, anonymous: false }
  return { name: entryName(entry), anonymous: true }
}

/** An anonymous component or class takes a PascalCase name. */
function classify(
  node: DeclarationRecord["node"],
  declared: { name: string; anonymous: boolean },
  readSignatures: (name: string) => ApiSignature[]
): { name: string; kind?: ApiDeclaration["kind"]; signatures: ApiSignature[] } {
  const pascal = pascalCase(declared.name)
  const signatures = readSignatures(declared.name)
  const kind = declarationKind(node, declared.anonymous ? pascal : declared.name, signatures)
  if (!declared.anonymous || (kind !== "component" && kind !== "class"))
    return { name: declared.name, kind, signatures }
  return { name: pascal, kind, signatures: readSignatures(pascal) }
}

function declarationKind(
  node: DeclarationRecord["node"],
  name: string,
  signatures: ApiSignature[]
): ApiDeclaration["kind"] | undefined {
  if (node.type === "TSTypeAliasDeclaration") return "type"
  if (node.type === "TSInterfaceDeclaration") return "interface"
  if (signatures.length > 0) return isComponent(name, signatures) ? "component" : "function"
  const kinds = new Map<string, ApiDeclaration["kind"]>([
    ["TSInterfaceDeclaration", "interface"],
    ["ClassDeclaration", "class"],
    ["TSTypeAliasDeclaration", "type"],
    ["VariableDeclarator", "variable"],
    ["TSEnumDeclaration", "enum"],
  ])
  return kinds.get(node.type)
}

/**
 * A React component has a PascalCase name, takes at most a props object, and
 * returns something React renders. Decorators and factories such as
 * `Column(name, nullable): PropertyDecorator` stay functions.
 */
function isComponent(name: string, signatures: ApiSignature[]): boolean {
  if (!/^[A-Z]/u.test(name) || /(?:Props|Options|Config)$/u.test(name)) return false
  return signatures.every(
    (signature) =>
      signature.parameters.filter((parameter) => parameter.name !== "this").length <= 1 &&
      isRenderable(signature.returnType)
  )
}

const renderableTypes = new Set([
  "JSX.Element",
  "ReactElement",
  "ReactNode",
  "ReactPortal",
  "null",
  "undefined",
])

/** `JSX.Element`, `ReactNode`, `ReactElement<…>`, `null`, a union of these, or a promise of one. */
function isRenderable(type: string): boolean {
  const parts = splitUnion(displayCode(type).trim())
  if (parts.length === 0 || parts.includes("")) return false
  return parts.every((part) => {
    const promised = /^Promise<([\s\S]*)>$/u.exec(part)
    if (promised != null) return isRenderable(promised[1])
    return renderableTypes.has(part.replace(/<[\s\S]*>$/u, "").replace(/^React\./u, ""))
  })
}

/** Alternatives of a union, without splitting inside type arguments or object types. */
function splitUnion(text: string): string[] {
  const parts: string[] = []
  let depth = 0
  let start = 0
  for (let index = 0; index < text.length; index++) {
    const character = text[index]
    if ("<([{".includes(character)) depth++
    else if (")]}".includes(character) || (character === ">" && text[index - 1] !== "=")) depth--
    else if (character === "|" && depth === 0) {
      parts.push(text.slice(start, index).trim())
      start = index + 1
    }
  }
  parts.push(text.slice(start).trim())
  // A union written with a leading `|` has an empty first alternative.
  return parts.length > 1 && parts[0] === "" ? parts.slice(1) : parts
}

/** `my-lib/date-picker` reads as `datePicker`; without an import path, the file name does. */
function entryName(entry: { file: string; importPath?: string }): string {
  const segments = (entry.importPath ?? entry.file.replace(/\.d\.[cm]?ts$/u, ""))
    .split(/[/\\]/u)
    .filter((part) => part !== "" && !part.startsWith("@"))
  const last =
    segments.at(-1) === "index" && segments.length > 1 ? segments.at(-2) : segments.at(-1)
  const name = (last ?? "")
    .split(/[^\p{L}\p{N}_$]+/u)
    .filter(Boolean)
    .map((word, index) => (index === 0 ? word : pascalCase(word)))
    .join("")
  return /^[\p{L}_$]/u.test(name) ? name : `default${pascalCase(name)}`
}

function pascalCase(name: string): string {
  return name === "" ? name : `${name[0].toUpperCase()}${name.slice(1)}`
}

function declarationSignature(
  node: DeclarationRecord["node"],
  context: TypeContext,
  metadata: {
    name: string
    signatures: ApiSignature[]
    variableKind?: NonNullable<DeclarationRecord["variableKind"]>
  }
): string {
  if (node.type === "TSTypeAliasDeclaration") return formatType(node, context)
  if (node.type === "TSInterfaceDeclaration" || node.type === "ClassDeclaration")
    return formatType({ start: node.start, end: node.body.start }, context)
      .replace(/^declare\s+/u, "")
      .trim()
  if (metadata.signatures.length > 0) return metadata.signatures.map((item) => item.text).join("\n")
  if (node.type === "VariableDeclarator") {
    return `${metadata.variableKind ?? "const"} ${metadata.name}: ${variableType(node, context)}`
  }
  return formatType(node, context).replace(/^declare\s+/u, "")
}

function variableType(
  node: Extract<DeclarationRecord["node"], { type: "VariableDeclarator" }>,
  context: TypeContext
): string {
  const annotation = annotationOf(node.id)
  if (annotation != null) return formatType(annotation, context)
  const initializer = node.init
  if (
    initializer != null &&
    ((initializer.type === "Literal" && !("regex" in initializer)) ||
      (initializer.type === "UnaryExpression" &&
        initializer.operator === "-" &&
        initializer.argument.type === "Literal" &&
        (typeof initializer.argument.value === "number" || "bigint" in initializer.argument)))
  )
    return formatType(initializer, context)
  return "/* type not declared */"
}
