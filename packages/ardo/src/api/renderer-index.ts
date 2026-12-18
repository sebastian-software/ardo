import type { ApiLabels } from "./labels"
import type { ApiDeclaration, DeclarationDocsResult } from "./types"

import { apiIndexDescription } from "./page-description"

type IndexOptions = { url: (item: ApiDeclaration) => string; labels: ApiLabels }

/** The API index lists public pages by kind within each entry point. */
export function renderIndex(
  items: ApiDeclaration[],
  options: IndexOptions & { title: string }
): DeclarationDocsResult["pages"][number] {
  const lines = [`# ${options.title}`, ""]
  const byImport = new Map<string | undefined, ApiDeclaration[]>()
  for (const item of items) {
    const group = byImport.get(item.importPath) ?? []
    group.push(item)
    byImport.set(item.importPath, group)
  }
  const grouped = !(byImport.size === 1 && byImport.has(undefined))
  for (const [importPath, group] of byImport) {
    if (grouped)
      lines.push(`## ${importPath == null ? options.labels.otherExports : `\`${importPath}\``}`, "")
    lines.push(...renderIndexKinds(group, options, grouped ? "###" : "##"))
  }
  return {
    path: "index.md",
    content: lines.join("\n"),
    frontmatter: {
      title: options.title,
      description: apiIndexDescription(options.labels),
      lede: false,
      sidebar_position: 0,
      contentWidth: "page",
      _ardoApi: { section: options.title },
    },
  }
}

export function renderIndexKinds(
  items: ApiDeclaration[],
  { url, labels }: IndexOptions,
  heading: "##" | "###"
): string[] {
  const lines: string[] = []
  const groups = new Map<ApiDeclaration["kind"], ApiDeclaration[]>()
  for (const item of items) {
    const group = groups.get(item.kind) ?? []
    group.push(item)
    groups.set(item.kind, group)
  }
  for (const [kind, group] of groups) {
    lines.push(`${heading} ${labels[kind]}`, "")
    for (const item of group)
      lines.push(
        `- [${item.exportName === "default" && item.namespace != null ? "default" : item.name}](${url(item)})`
      )
    lines.push("")
  }
  return lines
}
