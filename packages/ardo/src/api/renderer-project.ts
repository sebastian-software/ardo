import { compileJsx } from "ferromark"

import type { ApiLabels } from "./labels"
import type { ApiRenderContext } from "./renderer-markdown"
import type { ApiDeclaration, DeclarationDocsResult } from "./types"

import { englishApiLabels } from "./labels"
import {
  foldedPropsTypes,
  importStatement,
  type LinkTarget,
  renderComponent,
  renderDeclaration,
  sharedPropsTables,
} from "./renderer"
import { apiPageDescription } from "./page-description"
import { renderDescription, renderSections } from "./renderer-comments"
import { renderIndex, renderIndexKinds } from "./renderer-index"
import { codeBlock } from "./renderer-markdown"
import { declarationUrl, namespaceKey, registerPages } from "./renderer-paths"
import { accessibleDeclaration, fullApiName } from "./type-links"

type Page = DeclarationDocsResult["pages"][number]
type PageUrl = (item: ApiDeclaration) => string

export function renderDeclarationDocs(
  items: ApiDeclaration[],
  out: string,
  { title, labels = englishApiLabels }: { title: string; labels?: ApiLabels }
): Page[] {
  const folded = foldedPropsTypes(items)
  const pageItems = items.filter((item) => !folded.has(item))
  const paths = registerPages(pageItems)
  const url = (item: ApiDeclaration) => declarationUrl(out, paths.get(item) ?? "")
  const propsId = propsHeadingId(labels)
  const targets = createLinkTargets(pageItems, folded, { url, propsId })
  const shared = sharedPropsTables(pageItems, targets, propsId)
  const members = indexNamespaceMembers(pageItems)
  const pages = pageItems.map((item) =>
    renderPage(
      item,
      {
        labels,
        links: { get: (name) => accessibleDeclaration(targets.get(name) ?? [], item, name)?.url },
      },
      {
        path: paths.get(item) ?? "",
        ownPropsUrl: `${url(item)}#${propsId}`,
        sharedProps: shared.has(item),
        title,
        url,
        members,
      }
    )
  )
  const top = pageItems.filter((item) => item.namespace == null)
  return [renderIndex(top, { url, title, labels }), ...pages]
}

function createLinkTargets(
  items: ApiDeclaration[],
  folded: Map<ApiDeclaration, ApiDeclaration>,
  { url, propsId }: { url: PageUrl; propsId: string }
): Map<string, LinkTarget[]> {
  const targets = new Map<string, LinkTarget[]>()
  const addTarget = (declaration: ApiDeclaration, target: string) => {
    for (const name of new Set([declaration.name, fullApiName(declaration)])) {
      const group = targets.get(name) ?? []
      group.push({ url: target, declaration })
      targets.set(name, group)
    }
  }
  for (const item of items) addTarget(item, url(item))
  for (const [propsType, component] of folded) addTarget(propsType, `${url(component)}#${propsId}`)
  return targets
}

function indexNamespaceMembers(items: ApiDeclaration[]): Map<string, ApiDeclaration[]> {
  const members = new Map<string, ApiDeclaration[]>()
  for (const item of items) {
    if (item.namespace == null) continue
    const key = namespaceKey(item, item.namespace)
    const group = members.get(key) ?? []
    group.push(item)
    members.set(key, group)
  }
  return members
}

function propsHeadingId(labels: ApiLabels): string {
  return labels.props === englishApiLabels.props
    ? "props"
    : (compileJsx(`## ${labels.props}`, { headingIds: true }).headings[0]?.id ?? "props")
}

function renderPage(
  item: ApiDeclaration,
  context: ApiRenderContext,
  options: {
    path: string
    title: string
    url: PageUrl
    ownPropsUrl: string
    sharedProps: boolean
    members: ReadonlyMap<string, ApiDeclaration[]>
  }
): Page {
  const frontmatter = pageFrontmatter(item, options.title, context)
  if (item.kind === "namespace") {
    const children =
      options.members.get(namespaceKey(item, [...(item.namespace ?? []), item.name])) ?? []
    return {
      path: options.path,
      content: renderNamespace(item, context, { children, url: options.url }).join("\n"),
      frontmatter: children.length === 0 ? { ...frontmatter, sidebar: "leaf" } : frontmatter,
    }
  }
  const lines =
    item.kind === "component"
      ? renderComponent(item, context, options)
      : renderDeclaration(item, context)
  return { path: options.path, content: lines.join("\n"), frontmatter }
}

function pageFrontmatter(
  item: ApiDeclaration,
  title: string,
  { labels, links }: ApiRenderContext
): Page["frontmatter"] {
  const category = labels[item.namespace == null ? item.kind : "namespace"]
  const name = fullApiName(item)
  return {
    title: name,
    // The page body already shows the summary; the description is only for search and sharing.
    description: apiPageDescription(name, item.comment, { labels, links }),
    lede: false,
    contentWidth: "page",
    _ardoApi: {
      section: [title, category, ...(item.namespace ?? [])].join(" > "),
      ...(item.namespace == null ? { category } : {}),
    },
  }
}

function renderNamespace(
  item: ApiDeclaration,
  context: ApiRenderContext,
  { children, url }: { children: ApiDeclaration[]; url: PageUrl }
): string[] {
  const imported = importStatement(item)
  const lines = [`# ${fullApiName(item)}`, "", ...renderDescription(item.comment, context)]
  if (imported != null)
    lines.push(
      codeBlock(item.namespace == null ? imported : `${imported}\n\n${fullApiName(item)}`),
      ""
    )
  lines.push(...renderIndexKinds(children, { url, labels: context.labels }, "##"))
  lines.push(...renderSections(item.comment, context, "##"))
  return lines
}
