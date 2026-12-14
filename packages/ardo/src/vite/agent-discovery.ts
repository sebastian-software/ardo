import { absoluteSiteUrl } from "../config/site-url"
import type { ResolvedConfig } from "../config/types"
import type { RouteManifestEntry } from "./route-manifest"

import { AGENT_SKILLS_INDEX_PATH } from "./agent-skills"
import { hasPageMarkdownFiles, toPageMarkdownPath } from "./llms-pages"
import { getLlmsAssetNames } from "./llms-text"
import { openApiSpecMediaType, type OpenApiSpecFile } from "./openapi"
import { createCurrentRouteIdentity } from "./route-identity"

/**
 * Agent discovery (ARD v0.91 entries in the AI Catalog 1.0 envelope). `ard.json` and
 * `ai-catalog.json` get the same bytes, which both schemas accept. The entries point at what the
 * build writes, such as the `llms.txt` index, Markdown overview, OpenAPI spec, and skills index.
 */

export const AGENT_DISCOVERY_FILE_NAMES = [".well-known/ard.json", ".well-known/ai-catalog.json"]

export type AgentCatalogEntry = {
  identifier: string
  displayName: string
  type: string
  url: string
  representativeQueries: [string, string]
}

export type AgentDiscoveryManifest = {
  specVersion: "1.0"
  host: { displayName: string; identifier: string; documentationUrl: string }
  entries: AgentCatalogEntry[]
}

/** An entry before its identifier, which needs the publisher and the key. */
type CatalogDraft = Omit<AgentCatalogEntry, "identifier"> & { key: string }

/** Requires an absolute `siteUrl` and the origin root; check `isAgentDiscoveryEnabled` first. */
export function createAgentDiscoveryManifest(
  entries: RouteManifestEntry[],
  config: ResolvedConfig,
  options: { skillsIndexPublished: boolean; openApiSpec?: OpenApiSpecFile }
): AgentDiscoveryManifest {
  const drafts = [
    ...llmsDraft(config),
    ...homeDraft(entries, config),
    ...skillsDraft(config, options.skillsIndexPublished),
    ...openApiDraft(config, options.openApiSpec),
  ]
  const publisher = publisherOf(config.siteUrl)
  return {
    specVersion: "1.0",
    host: {
      displayName: config.title,
      identifier: absoluteSiteUrl("/", config.siteUrl),
      documentationUrl: absoluteSiteUrl("/", config.siteUrl),
    },
    entries: drafts.map(({ key, ...entry }) => ({
      // The namespace is `docs`: discovery requires the origin root, so there is no base segment.
      identifier: `urn:air:${publisher}:docs:${key}`,
      ...entry,
    })),
  }
}

function openApiDraft(config: ResolvedConfig, spec: OpenApiSpecFile | undefined): CatalogDraft[] {
  if (spec === undefined) return []
  return [
    {
      key: "openapi",
      displayName: `${config.title} OpenAPI specification`,
      type: openApiSpecMediaType(spec),
      url: absoluteSiteUrl(`/${spec}`, config.siteUrl),
      representativeQueries: [
        `Find the ${config.title} OpenAPI specification`,
        `Look up the ${config.title} API endpoints and schemas`,
      ],
    },
  ]
}

function llmsDraft(config: ResolvedConfig): CatalogDraft[] {
  if (config.seo.llms === false) return []
  const title = config.title
  return [
    {
      key: "index",
      displayName: `${title} documentation index`,
      type: "text/plain",
      url: absoluteSiteUrl(`/${getLlmsAssetNames(config).indexFileName}`, config.siteUrl),
      representativeQueries: [`Find the ${title} documentation`, `List topics covered by ${title}`],
    },
  ]
}

/** Only the homepage's own Markdown twin counts; a TSX homepage has none. */
function homeDraft(entries: RouteManifestEntry[], config: ResolvedConfig): CatalogDraft[] {
  if (!hasPageMarkdownFiles(config)) return []
  const homePath = createCurrentRouteIdentity("/", config).publicPath
  const home = entries.find(
    (entry) =>
      entry.source === "markdown" && entry.metadata.llms !== false && entry.publicPath === homePath
  )
  if (home === undefined) return []
  const title = config.title
  return [
    {
      key: "home",
      displayName: `${title} overview`,
      type: "text/markdown",
      url: absoluteSiteUrl(toPageMarkdownPath(home.publicPath), config.siteUrl),
      representativeQueries: [`Get started with ${title}`, `Read an overview of ${title}`],
    },
  ]
}

function skillsDraft(config: ResolvedConfig, skillsIndexPublished: boolean): CatalogDraft[] {
  if (!skillsIndexPublished) return []
  const title = config.title
  return [
    {
      key: "skills",
      displayName: `${title} agent skills`,
      type: "application/json",
      url: absoluteSiteUrl(AGENT_SKILLS_INDEX_PATH, config.siteUrl),
      representativeQueries: [
        `Find agent skills published by ${title}`,
        `Install a skill for working with ${title}`,
      ],
    },
  ]
}

/** The publisher is the authority in each identifier, so keep only characters a URN allows. */
function publisherOf(siteUrl: string): string {
  const host = new URL(siteUrl).hostname
    .toLowerCase()
    .replace(/\.$/u, "")
    .replaceAll(/[^a-z0-9.-]/gu, "-")
  return host || "localhost"
}
