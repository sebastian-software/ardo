import path from "node:path"
import { absoluteSiteUrl } from "../config/site-url"
import type { MetadataConfig, ResolvedConfig } from "../config/types"

import { extractFrontmatterValue } from "./markdown-frontmatter"
import { buildBlogPostingEntry, buildTechArticleEntry } from "./markdown-structured-data"
import { isPathInsideDirectory, routeFileStem } from "./path-utils"
import { createSourceRouteIdentity } from "./route-identity"
import { spellPagePath } from "../runtime/trailing-slash"
import type { PublicationPostArticle, PublicationPostBinding } from "./publication-routes"

type MarkdownMetaState = {
  resolvedConfig?: ResolvedConfig
  routesDir: string
  /** The binding of a generated publication post, whose site module may export `meta`. */
  publicationPost?: (file: string) => PublicationPostBinding | undefined
}

type MetaInput = {
  /** A publication post's facts, which make its JSON-LD block a `BlogPosting`. */
  article?: PublicationPostArticle
  canonical?: string
  /** The deployment base that root-relative URL values are served under, such as `/docs/`. */
  deploymentBase: string
  /** Locale id of the route, when the project has locales. */
  inLanguage?: string
  jsonLd: boolean
  pageTitle: string
  routePath: string
  siteMetadata: MetadataConfig
  /** Absolute URL of the site root, including the deployment base path. */
  siteRootUrl?: string
  siteUrl: string
  siteTitle: string
  titleSeparator: string
  description?: string
  ogDescription?: string
  ogImage?: string
  ogTitle?: string
  ogType?: string
  twitterCard?: string
  twitterDescription?: string
  twitterImage?: string
  twitterTitle?: string
}

type ResolvedSocialMeta = {
  canonicalUrl?: string
  description: string
  fullTitle: string
  ogDescription: string
  ogImage?: string
  ogTitle: string
  ogType: string
  twitterCard: string
  twitterDescription: string
  twitterImage?: string
  twitterSite?: string
  twitterTitle: string
}

export function transformMarkdownMeta(
  code: string,
  id: string,
  state: MarkdownMetaState
): { code: string; map: null } | undefined {
  if (!shouldInjectMeta(code, id, state)) {
    return undefined
  }

  const post = state.publicationPost?.(id.split("?", 1)[0])
  // Only the page's own top-level frontmatter describes it: nested values such as a feature
  // list's `title` or a post's author `description` never do.
  const read = (key: string) => extractFrontmatterValue(code, key)
  const pageTitle = read("title")
  if (pageTitle == null || pageTitle === "") {
    return undefined
  }

  const siteTitle = state.resolvedConfig?.title ?? "Ardo"
  const titleSeparator = state.resolvedConfig?.titleSeparator ?? " | "
  const description = read("description") ?? state.resolvedConfig?.description ?? ""
  const siteUrl = state.resolvedConfig?.siteUrl ?? ""
  const deploymentBase = state.resolvedConfig?.deploymentBase ?? "/"
  const route = getSourceRoute(id, state)
  const entries = buildMetaEntries({
    ...(post == null ? {} : { article: post.article }),
    canonical: read("canonical"),
    deploymentBase,
    inLanguage: route.localeId,
    jsonLd: state.resolvedConfig?.seo.jsonLd !== false,
    pageTitle,
    routePath: route.publicPath,
    siteMetadata: state.resolvedConfig?.metadata ?? {},
    siteRootUrl: toAbsoluteUrl(deploymentBase, { deploymentBase, siteUrl }),
    siteUrl,
    siteTitle,
    titleSeparator,
    description,
    ogDescription: read("ogDescription"),
    ogImage: read("ogImage"),
    ogTitle: read("ogTitle"),
    ogType: read("ogType"),
    twitterCard: read("twitterCard"),
    twitterDescription: read("twitterDescription"),
    twitterImage: read("twitterImage"),
    twitterTitle: read("twitterTitle"),
  })
  return {
    code: `${code}\nexport const meta = () => ${metaValue(entries, post)};\n`,
    map: null,
  }
}

/**
 * A publication post adds its feed links to the defaults and hands them to the site module's
 * `meta` export, if any (see mdx-compile).
 */
function metaValue(entries: string[], post: PublicationPostBinding | undefined): string {
  const defaults = `[${entries.join(", ")}]`
  return post == null ? defaults : `_ardoPostMeta(${defaults})`
}

/** The route's locale and canonical public path, spelled by the site's `trailingSlash`. */
function getSourceRoute(
  id: string,
  state: MarkdownMetaState
): { localeId?: string; publicPath: string } {
  const { routesDir } = state
  const useWindowsPaths =
    path.sep === "\\" || /^[a-z]:[\\/]/iu.test(routesDir) || routesDir.startsWith("\\\\")
  const relative = useWindowsPaths
    ? path.win32.relative(routesDir, id).replaceAll("\\", "/")
    : path.posix.relative(routesDir, id)
  const extension = relative.endsWith(".mdx") ? ".mdx" : ".md"
  const name = routeFileStem(relative, extension).replace(/(?:^|\/)(?:index|home)$/u, "")
  const routePath = `/${name}`
  if (state.resolvedConfig == null) {
    return { publicPath: routePath }
  }

  const identity = createSourceRouteIdentity(routePath, state.resolvedConfig)
  const { trailingSlash, deploymentBase } = state.resolvedConfig
  return {
    localeId: identity.localeId,
    publicPath: spellPagePath(identity.publicPath, trailingSlash, deploymentBase),
  }
}

function shouldInjectMeta(code: string, id: string, state: MarkdownMetaState): boolean {
  return isMarkdownFile(id) && isPathInsideDirectory(id, state.routesDir) && !hasMetaExport(code)
}

function buildMetaEntries(input: MetaInput): string[] {
  const meta = resolveSocialMeta(input)
  return [
    ...buildBaseMetaEntries(meta),
    ...buildOpenGraphMetaEntries(meta),
    ...buildTwitterMetaEntries(meta),
    ...buildStructuredDataEntries(input, meta),
  ]
}

function resolveSocialMeta(input: MetaInput): ResolvedSocialMeta {
  const fullTitle = `${input.pageTitle}${input.titleSeparator}${input.siteTitle}`
  const description = input.description ?? ""
  const ogTitle = input.ogTitle ?? fullTitle
  const ogDescription = input.ogDescription ?? description
  const ogImage = toAbsoluteUrl(input.ogImage ?? input.siteMetadata.image, input)
  const canonicalUrl = toAbsoluteUrl(input.canonical ?? input.routePath, input)

  return {
    canonicalUrl,
    description,
    fullTitle,
    ogDescription,
    ogImage,
    ogTitle,
    ogType: input.ogType ?? input.siteMetadata.ogType ?? "article",
    twitterCard: input.twitterCard ?? input.siteMetadata.twitterCard ?? defaultTwitterCard(ogImage),
    twitterDescription: input.twitterDescription ?? ogDescription,
    twitterImage: toAbsoluteUrl(input.twitterImage ?? ogImage, input),
    twitterSite: input.siteMetadata.twitterSite,
    twitterTitle: input.twitterTitle ?? ogTitle,
  }
}

function buildBaseMetaEntries(meta: ResolvedSocialMeta): string[] {
  const entries = [`{ title: ${JSON.stringify(meta.fullTitle)} }`]
  if (meta.description !== "") {
    entries.push(`{ name: "description", content: ${JSON.stringify(meta.description)} }`)
  }
  return entries
}

function buildOpenGraphMetaEntries(meta: ResolvedSocialMeta): string[] {
  return [
    `{ property: "og:title", content: ${JSON.stringify(meta.ogTitle)} }`,
    ...optionalMetaEntry("property", "og:description", meta.ogDescription),
    `{ property: "og:type", content: ${JSON.stringify(meta.ogType)} }`,
    ...optionalMetaEntry("property", "og:image", meta.ogImage),
    ...optionalCanonicalEntries(meta.canonicalUrl),
  ]
}

function buildTwitterMetaEntries(meta: ResolvedSocialMeta): string[] {
  return [
    `{ name: "twitter:card", content: ${JSON.stringify(meta.twitterCard)} }`,
    `{ name: "twitter:title", content: ${JSON.stringify(meta.twitterTitle)} }`,
    ...optionalMetaEntry("name", "twitter:description", meta.twitterDescription),
    ...optionalMetaEntry("name", "twitter:image", meta.twitterImage),
    ...optionalMetaEntry("name", "twitter:site", meta.twitterSite),
  ]
}

// JSON-LD needs absolute URLs, so it is only emitted for a configured siteUrl.
function buildStructuredDataEntries(input: MetaInput, meta: ResolvedSocialMeta): string[] {
  if (!input.jsonLd || input.siteUrl.trim() === "") {
    return []
  }

  // A publication post is a `BlogPosting` in place of the `TechArticle`. Its image is the post's
  // own share image or cover, never the site-wide `metadata.image` that `og:image` falls back to.
  if (input.article != null) {
    const { article } = input
    return [
      buildBlogPostingEntry({
        ...article,
        mainEntityOfPage: meta.canonicalUrl,
        image: toAbsoluteUrl(article.image, input),
        siteName: input.siteTitle,
        siteRootUrl: input.siteRootUrl,
      }),
    ]
  }

  return [
    buildTechArticleEntry({
      headline: input.pageTitle,
      description: meta.description,
      url: meta.canonicalUrl,
      inLanguage: input.inLanguage,
      image: meta.ogImage,
      siteName: input.siteTitle,
      siteRootUrl: input.siteRootUrl,
    }),
  ]
}

function optionalMetaEntry(attribute: "name" | "property", key: string, value?: string): string[] {
  if (value == null || value === "") {
    return []
  }

  return [`{ ${attribute}: ${JSON.stringify(key)}, content: ${JSON.stringify(value)} }`]
}

function optionalCanonicalEntries(canonicalUrl?: string): string[] {
  if (canonicalUrl == null) {
    return []
  }

  return [
    `{ tagName: "link", rel: "canonical", href: ${JSON.stringify(canonicalUrl)} }`,
    `{ property: "og:url", content: ${JSON.stringify(canonicalUrl)} }`,
  ]
}

function isMarkdownFile(id: string): boolean {
  return id.endsWith(".md") || id.endsWith(".mdx")
}

// A page's own `meta` export starts a line of the compiled module. Code samples
// that show such an export end up inside string literals, so they do not match.
const META_EXPORT = /^export\s+(?:const|let|function|async\s+function)\s+meta\b/mu

function hasMetaExport(code: string): boolean {
  return META_EXPORT.test(code)
}

/**
 * An absolute URL as is; a root-relative or relative value, such as `/social.png`, as a URL on
 * the site under the deployment base, like the public file Vite serves there. A value that
 * already starts with the base keeps it once.
 */
function toAbsoluteUrl(
  value: string | undefined,
  { deploymentBase, siteUrl }: { deploymentBase: string; siteUrl: string }
): string | undefined {
  const trimmedValue = value?.trim()
  if (trimmedValue == null || trimmedValue === "") {
    return
  }

  if (
    trimmedValue.startsWith("http://") ||
    trimmedValue.startsWith("https://") ||
    trimmedValue.startsWith("//")
  ) {
    return trimmedValue
  }

  if (siteUrl.trim() === "") {
    return
  }

  return absoluteSiteUrl(withDeploymentBase(trimmedValue, deploymentBase), siteUrl.trim())
}

function withDeploymentBase(value: string, deploymentBase: string): string {
  const rootRelative = value.startsWith("/") ? value : `/${value}`
  const baseRoot = deploymentBase.replace(/\/$/u, "")
  if (baseRoot === "" || rootRelative === baseRoot || rootRelative.startsWith(`${baseRoot}/`)) {
    return rootRelative
  }
  return `${baseRoot}${rootRelative}`
}

function defaultTwitterCard(image: string | undefined) {
  return image == null ? "summary" : "summary_large_image"
}
