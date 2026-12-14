import type { ApiComment, ApiDeclaration, ApiExtractionDiagnostic } from "./types"

import { displayCode, TYPE_NAME, typeNames } from "./renderer-markdown"

/** `{@link Target}`, `{@link Target | label}`, `{@linkcode Target label}`. */
export const LINK_TAG = /\{@link(?:code|plain)?\b([^}]+)\}/gu

/**
 * The declaration a bare name on `from`'s page refers to. Several entry points
 * may document different declarations under one name; the reference then
 * prefers the one from the same declaration file, then from the same entry
 * point. Without a single match the name is ambiguous.
 */
export function selectDeclaration<T extends { declaration: ApiDeclaration }>(
  candidates: readonly T[],
  from: ApiDeclaration
): T | undefined {
  if (candidates.length <= 1) return candidates.at(0)
  const local = candidates.filter(({ declaration }) => sameNamespace(declaration, from))
  const scoped = local.length > 0 ? local : candidates
  if (scoped.length === 1) return scoped.at(0)
  const preferences = [
    (item: ApiDeclaration) => item === from,
    (item: ApiDeclaration) =>
      item.namespaceEntryPoint != null && item.namespaceEntryPoint === from.namespaceEntryPoint,
    (item: ApiDeclaration) => item.source.file === from.source.file,
    (item: ApiDeclaration) => item.importPath === from.importPath,
  ]
  for (const prefer of preferences) {
    const matches = scoped.filter((candidate) => prefer(candidate.declaration))
    if (matches.length === 1) return matches[0]
  }
  return undefined
}

export function accessibleDeclaration<T extends { declaration: ApiDeclaration }>(
  candidates: readonly T[],
  from: ApiDeclaration,
  name: string
): T | undefined {
  return selectDeclaration(
    name.includes(".")
      ? candidates
      : candidates.filter(
          ({ declaration }) => declaration.namespace == null || sameNamespace(declaration, from)
        ),
    from
  )
}

export function sameNamespace(left: ApiDeclaration, right: ApiDeclaration): boolean {
  return (
    (left.namespace === undefined && right.namespace === undefined) ||
    (left.namespace != null &&
      left.importPath === right.importPath &&
      left.namespaceEntryPoint === right.namespaceEntryPoint &&
      left.namespace.length === right.namespace?.length &&
      left.namespace.every((name, index) => name === right.namespace?.[index]))
  )
}

export function fullApiName(item: ApiDeclaration): string {
  return item.namespace == null
    ? item.name
    : [...item.namespace, item.exportName ?? item.name].join(".")
}

/** Report each documented name a page refers to that several declarations share. */
export function ambiguousReferences(items: ApiDeclaration[]): ApiExtractionDiagnostic[] {
  const byName = new Map<string, Array<{ declaration: ApiDeclaration }>>()
  for (const item of items) {
    for (const name of new Set([item.name, fullApiName(item)])) {
      const candidates = byName.get(name) ?? []
      candidates.push({ declaration: item })
      byName.set(name, candidates)
    }
  }
  const diagnostics: ApiExtractionDiagnostic[] = []
  for (const item of items) {
    for (const name of referencedNames(item)) {
      const candidates = (byName.get(name) ?? []).filter(
        ({ declaration }) =>
          name.includes(".") || declaration.namespace == null || sameNamespace(declaration, item)
      )
      if (candidates.length < 2 || selectDeclaration(candidates, item) != null) continue
      const sources = candidates.map(
        ({ declaration }) => declaration.importPath ?? declaration.source.file
      )
      diagnostics.push({
        file: item.source.file,
        message: `${item.name} refers to ${name}, which is ambiguous between ${sources.join(", ")}; the reference is not linked.`,
      })
    }
  }
  return diagnostics
}

function referencedNames(item: ApiDeclaration): Set<string> {
  const types = [item.signature]
  const comments = [item.comment]
  for (const signature of [
    ...item.signatures,
    ...item.properties.flatMap((property) => property.signatures),
  ]) {
    types.push(signature.text)
    comments.push(signature.comment)
  }
  for (const property of item.properties) {
    types.push(property.type)
    comments.push(property.comment)
  }
  const names = new Set<string>()
  for (const type of types)
    for (const match of displayCode(type).matchAll(TYPE_NAME))
      for (const name of typeNames(match[0])) names.add(name)
  for (const comment of comments) for (const name of linkTargets(comment)) names.add(name)
  return names
}

function linkTargets(comment: ApiComment): string[] {
  return [comment.description, ...comment.tags.map((tag) => tag.text)].flatMap((text) =>
    [...text.matchAll(LINK_TAG)].map((match) => match[1].trim().split(/[|\s]/u)[0])
  )
}
