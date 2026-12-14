import type {
  DeclarationModule,
  DeclarationReader,
  ResolvedDeclaration,
  ResolvedSymbol,
} from "./declaration-project"
import type { ApiDeclaration } from "./types"

import { isInternal, readComment } from "./comments"

type EntryPoint = { file: string; importPath?: string }
type ExtractionState = {
  reader: DeclarationReader
  added: Set<string>
  extract: (name: string, resolved: ResolvedDeclaration) => Promise<ApiDeclaration | undefined>
}

type NamespaceScope = {
  names: string[]
  ancestors: ReadonlySet<DeclarationModule>
}

export async function extractEntryPoint(
  entry: EntryPoint,
  state: ExtractionState
): Promise<ApiDeclaration[]> {
  const module = await state.reader.read(entry.file)
  return extractExports(module, { ...state, entry }, { names: [], ancestors: new Set() })
}

async function extractExports(
  module: DeclarationModule,
  state: ExtractionState & { entry: EntryPoint },
  scope: NamespaceScope
): Promise<ApiDeclaration[]> {
  if (scope.ancestors.has(module)) return []
  const ancestors = new Set(scope.ancestors).add(module)
  const items: ApiDeclaration[] = []
  for (const [name, symbol] of await state.reader.exportsOf(module)) {
    // Keep an export at its first entry point, but document alternate namespace paths.
    const owner = symbol.declaration?.module ?? symbol.namespace
    const key = JSON.stringify([
      owner?.id,
      symbol.declaration?.name,
      scope.names.length === 0 ? undefined : state.entry.file,
      ...scope.names,
      name,
    ])
    if (state.added.has(key)) continue
    state.added.add(key)
    const item =
      symbol.declaration == null
        ? extractNamespace(name, symbol)
        : await state.extract(name, symbol.declaration)
    if (item == null) continue
    items.push({
      ...item,
      ...(state.entry.importPath == null ? {} : { importPath: state.entry.importPath }),
      ...(scope.names.length === 0 ? {} : { namespace: scope.names }),
      ...(item.kind === "namespace" || scope.names.length > 0
        ? { namespaceEntryPoint: state.entry.file }
        : {}),
    })
    if (item.kind === "namespace" && symbol.namespace != null)
      items.push(
        ...(await extractExports(symbol.namespace, state, {
          names: [...scope.names, item.name],
          ancestors,
        }))
      )
  }
  return items
}

function extractNamespace(name: string, symbol: ResolvedSymbol): ApiDeclaration | undefined {
  const location = symbol.namespaceExport
  if (location == null) return undefined
  const { module, start } = location
  const comment = readComment(module.source, module.comments, start)
  if (isInternal(comment)) return undefined
  return {
    name,
    kind: "namespace",
    signature: "",
    comment,
    signatures: [],
    properties: [],
    propertiesComplete: true,
    source: { file: module.file, line: module.source.slice(0, start).split("\n").length },
  }
}
