import type { ApiDeclaration } from "./types"

function categoryPath(kind: ApiDeclaration["kind"]): string {
  return kind === "class" ? "classes" : `${kind}s`
}

/** Identify a namespace within an entry point. */
export function namespaceKey(item: ApiDeclaration, names: readonly string[]): string {
  return JSON.stringify([item.namespaceEntryPoint ?? item.importPath, ...names])
}

/** A unique page path per declaration, with namespace members under their own index. */
export function registerPages(items: ApiDeclaration[]): Map<ApiDeclaration, string> {
  const used = new Set<string>()
  const paths = new Map<ApiDeclaration, string>()
  const namespaces = new Map<string, string>()
  for (const item of items) {
    const folder =
      item.namespace == null
        ? categoryPath(item.kind)
        : (namespaces.get(namespaceKey(item, item.namespace)) ?? "namespaces")
    const slug = pageSlug(item)
    let name = slug
    let index = 2
    while (used.has(`${folder}/${name}`)) name = `${slug}-${index++}`
    const stem = `${folder}/${name}`
    used.add(stem)
    if (item.kind === "namespace") {
      namespaces.set(namespaceKey(item, [...(item.namespace ?? []), item.name]), stem)
      paths.set(item, `${stem}/index.md`)
    } else paths.set(item, `${stem}.md`)
  }
  return paths
}

function pageSlug(item: ApiDeclaration): string {
  const slug =
    item.name
      .toLowerCase()
      .replaceAll(/[^\p{L}\p{N}]+/gu, "-")
      .replaceAll(/^-|-$/gu, "") || "export"
  // These stems are directory indexes, which would replace the category or namespace page.
  // A namespace's own page lives one folder deeper, so it keeps its name.
  return item.kind !== "namespace" && /^(?:home|index)$/u.test(slug) ? `${slug}-export` : slug
}

export function declarationUrl(out: string, file: string): string {
  return `/${out}/${file.endsWith("/index.md") ? file.slice(0, -9) : file.slice(0, -3)}`
}
