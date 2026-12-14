import type { ContentSignalsConfig, ResolvedConfig } from "../config/types"
import type { AgentOutputs } from "./agent-outputs"
import { AGENT_SKILLS_INDEX_PATH } from "./agent-skills"
import { isDynamicRoutePath, type RouteManifestEntry } from "./route-manifest"

import { createVersioningBuildOutputAssets, getVersioningRedirects } from "./build-versioning"
import { missingSiteUrlNotice } from "../config/seo"
import { getCurrentVersion } from "../config/versioning"
import { createMarkdownRedirects } from "./markdown-redirects"
import { createLlmsTextAssets, type LlmsTextOptions } from "./llms-text"
import type { OpenApiSpecAsset } from "./openapi"
import { createCurrentRouteIdentity, toAbsoluteUrl } from "./route-identity"
import { generateSitemap } from "./sitemap"
import { serializeJsonLd } from "../runtime/json-ld"
import { spellPagePath } from "../runtime/trailing-slash"
import path from "node:path"
import { getGitFileTimestamps, sourceHistoryDirectory } from "./git-utils"
import { normalizePath } from "./path-utils"

export { generateSitemap } from "./sitemap"

export type BuildOutputAsset = {
  fileName: string
  source: string
}

export function reportBuildOutputNotices(
  logger: { warn: (message: string) => void },
  config: ResolvedConfig
) {
  const notice = missingSiteUrlNotice(config)
  if (notice != null) console.log(`[ardo] ${notice}`)
  const trailingSlash = trailingSlashWarning(config)
  if (trailingSlash != null) logger.warn(trailingSlash)
}

/**
 * Without `trailingSlash`, sitemap entries and default canonical links end without the slash while
 * internal links and publication URLs end with it. With absolute URLs published, warn about it.
 */
export function trailingSlashWarning(
  config: Pick<ResolvedConfig, "siteUrl" | "trailingSlash">
): string | undefined {
  if (config.siteUrl === "" || config.trailingSlash !== undefined) return undefined
  return [
    "[ardo] siteUrl is set but trailingSlash is not, so sitemap entries and canonical links end",
    "without a slash (/guide) while internal links end with one (/guide/). Hosts such as GitHub",
    "Pages redirect /guide to /guide/, so the canonical links name redirecting URLs. Set",
    "trailingSlash to true or false to use one spelling everywhere.",
  ].join(" ")
}

export function generateRobots(config: ResolvedConfig) {
  const robotsConfig = typeof config.seo.robots === "object" ? config.seo.robots : {}
  const allowRules = robotsConfig.allow ?? ["/"]
  const disallowRules = robotsConfig.disallow ?? []
  const lines = ["User-agent: *"]
  const contentSignals = generateContentSignalsLine(robotsConfig.contentSignals)
  if (contentSignals !== undefined) {
    lines.push(contentSignals)
  }

  for (const rule of allowRules) {
    lines.push(`Allow: ${rule}`)
  }

  for (const rule of disallowRules) {
    lines.push(`Disallow: ${rule}`)
  }

  if (config.siteUrl !== "" && config.seo.sitemap !== false) {
    lines.push(`Sitemap: ${toAbsoluteUrl("/sitemap.xml", config)}`)
  }
  return `${lines.join("\n")}\n`
}

/** `Content-Signal: search=yes, ai-input=yes, ai-train=no`, listing only the signals that are set. */
function generateContentSignalsLine(signals: ContentSignalsConfig | undefined) {
  const values = [
    ["search", signals?.search],
    ["ai-input", signals?.aiInput],
    ["ai-train", signals?.aiTrain],
  ] as const
  const pairs = values.flatMap(([name, value]) =>
    value === undefined ? [] : [`${name}=${value ? "yes" : "no"}`]
  )
  return pairs.length === 0 ? undefined : `Content-Signal: ${pairs.join(", ")}`
}

export function collectRedirects(entries: RouteManifestEntry[], config: ResolvedConfig) {
  const redirects = [...config.redirects]
  redirects.push(...getVersioningRedirects(config, entries))

  // Generated redirects end at the page's canonical spelling, so they need no second hop.
  const target = (publicPath: string) =>
    spellPagePath(publicPath, config.trailingSlash, config.deploymentBase)
  for (const entry of entries) {
    if (
      config.i18n !== false &&
      config.i18n.redirectUnlocalized === true &&
      config.i18n.prefixDefaultLocale !== false &&
      entry.sourceLocaleId === config.i18n.defaultLocale &&
      entry.routePath !== "/" &&
      !config.i18n.locales.some(({ id }) => id === entry.routePath.split("/")[1])
    ) {
      redirects.push({
        from: createCurrentRouteIdentity(entry.routePath, { ...config, i18n: false }).publicPath,
        to: target(entry.publicPath),
      })
    }
    for (const from of entry.metadata.redirectFrom ?? []) {
      // Keep `from` as the authored static source path; `to` uses the canonical
      // public route because generated HTML and provider redirects share this contract.
      redirects.push({ from, to: target(entry.publicPath) })
    }
  }

  const deduped = dedupeRedirects(redirects)
  assertRedirectsAreUnambiguous(deduped, entries, config.deploymentBase)
  return deduped
}

/**
 * Hosts disagree when a source has several targets (Netlify takes the first, and both write the
 * same HTML file) or when it is also a page (Vercel redirects before serving files, static hosts
 * serve the page). Both are configuration mistakes, so the build stops with all of them.
 */
function assertRedirectsAreUnambiguous(
  redirects: Array<{ from: string; to: string }>,
  entries: RouteManifestEntry[],
  deploymentBase: string
): void {
  const source = (from: string) => withoutTrailingSlash(toRedirectSourcePath(from, deploymentBase))
  const pages = new Set(
    entries
      .filter((entry) => !isDynamicRoutePath(entry.routePath))
      .map((entry) => withoutTrailingSlash(entry.publicPath))
  )
  const targets = new Map<string, { from: string; to: string }>()
  const problems: string[] = []
  for (const redirect of redirects) {
    const key = source(redirect.from)
    if (pages.has(key)) {
      problems.push(
        `${redirect.from} redirects to ${redirect.to}, but it is also a page. Remove the redirect or move the page.`
      )
    }
    const previous = targets.get(key)
    if (previous === undefined) targets.set(key, redirect)
    else if (withoutTrailingSlash(previous.to) !== withoutTrailingSlash(redirect.to)) {
      problems.push(
        `${redirect.from} redirects to both ${previous.to} and ${redirect.to}. Keep one target.`
      )
    }
  }
  if (problems.length > 0) {
    throw new Error(`[ardo] Conflicting redirects:\n${problems.map((p) => `- ${p}`).join("\n")}`)
  }
}

function withoutTrailingSlash(value: string): string {
  return value.length > 1 ? value.replace(/\/+$/u, "") : value
}

export function generateRedirectHtml(to: string) {
  const escapedTo = escapeHtml(to)
  // The JSON-LD serializer escapes `<`, so a target cannot close the inline script.
  return [
    "<!doctype html>",
    '<html lang="en">',
    "<head>",
    '  <meta charset="utf-8">',
    `  <meta http-equiv="refresh" content="0; url=${escapedTo}">`,
    `  <link rel="canonical" href="${escapedTo}">`,
    `  <script>const target=new URL(${serializeJsonLd(to)},location.href);if(target.origin===location.origin){if(!target.search)target.search=location.search;if(!target.hash)target.hash=location.hash}location.replace(target.href)</script>`,
    "</head>",
    `<body><a href="${escapedTo}">Continue</a></body>`,
    "</html>",
    "",
  ].join("\n")
}

function netlifyRedirectField(value: string): string {
  return value.replaceAll(/[\s\p{Cc}#]/gu, (character) => encodeURIComponent(character))
}

export type BuildRedirect = { from: string; to: string; force?: boolean }

export function generateNetlifyRedirects(redirects: BuildRedirect[]) {
  return `${redirects.map(({ from, to, force }) => `${netlifyRedirectField(from)} ${netlifyRedirectField(to)} 301${force === true ? "!" : ""}`).join("\n")}\n`
}

export function generateVercelRedirects(redirects: Array<{ from: string; to: string }>) {
  return `${JSON.stringify(
    {
      redirects: redirects.map((redirect) => ({
        source: redirect.from,
        destination: redirect.to,
        permanent: true,
      })),
    },
    null,
    2
  )}\n`
}

function openApiAssets(config: ResolvedConfig, spec?: OpenApiSpecAsset): BuildOutputAsset[] {
  if (!spec) return []
  const version = config.versioning === false ? undefined : getCurrentVersion(config.versioning)
  const folder = version?.path.slice(config.deploymentBase.length)
  // The reference index can live under the current version and link within its base.
  return folder ? [spec, { ...spec, fileName: `${folder}${spec.fileName}` }] : [spec]
}

export function createBuildOutputAssets(
  entries: RouteManifestEntry[],
  config: ResolvedConfig,
  llms: LlmsTextOptions & {
    /** With it, sitemap dates of pages without post dates come from their last Git commit. */
    routesDir?: string
    /** Those commit times by path relative to `routesDir`; read from Git when absent. */
    commits?: ReadonlyMap<string, number>
    agent?: Pick<AgentOutputs, "assets">
    openApiSpec?: OpenApiSpecAsset
  } = {}
): BuildOutputAsset[] {
  const assets: BuildOutputAsset[] = []
  if (config.siteUrl !== "" && config.seo.sitemap !== false) {
    const commits =
      llms.routesDir == null
        ? undefined
        : (llms.commits ?? getGitFileTimestamps(sourceHistoryDirectory(llms.routesDir, config)))
    const commitTime = (filePath: string) =>
      llms.routesDir == null
        ? undefined
        : commits?.get(normalizePath(path.relative(llms.routesDir, filePath)))
    assets.push({
      fileName: "sitemap.xml",
      source: generateSitemap(entries, config, commitTime),
    })
  }

  if (config.seo.robots !== false) {
    assets.push({ fileName: "robots.txt", source: generateRobots(config) })
  }

  assets.push(...openApiAssets(config, llms.openApiSpec))

  if (config.seo.llms !== false) {
    const skillsIndexPublished = llms.agent?.assets.some(
      ({ fileName }) => `/${fileName}` === AGENT_SKILLS_INDEX_PATH
    )
    assets.push(
      ...createLlmsTextAssets(entries, config, {
        ...llms,
        openApiSpecUrl:
          llms.openApiSpec == null ? undefined : toAbsoluteUrl(llms.openApiSpec.fileName, config),
        skillsIndexPublished,
      })
    )
  }

  assets.push(...createVersioningBuildOutputAssets(config))

  const redirects = collectRedirects(entries, config)
  if (redirects.length > 0)
    assets.push(...createRedirectAssets(redirects, { entries, config, assets }))

  return assets
}

function createRedirectAssets(
  redirects: Array<{ from: string; to: string }>,
  input: RedirectAssetInput
): BuildOutputAsset[] {
  const { deploymentBase } = input.config
  const markdown = createMarkdownRedirects(redirects, {
    ...input,
    sourcePath: (from) => toRedirectSourcePath(from, deploymentBase),
  })
  const markdownRedirects = markdown.map(({ redirect }) => redirect)
  // Encoding a fragment as %23 makes it part of the filename. Serve the static
  // Markdown copy for these aliases instead of forcing a redirect to a missing file.
  const netlify = [...redirects, ...markdownRedirects.filter(({ to }) => !to.includes("#"))]
  const assets: BuildOutputAsset[] = [
    { fileName: "_redirects", source: generateNetlifyRedirects(netlify) },
    {
      fileName: "vercel.json",
      source: generateVercelRedirects([...redirects, ...markdownRedirects]),
    },
    ...markdown.map(({ asset }) => asset),
  ]

  for (const redirect of redirects) {
    assets.push({
      fileName: toRedirectAssetName(redirect.from, deploymentBase),
      source: generateRedirectHtml(redirect.to),
    })
  }

  return assets
}

type RedirectAssetInput = {
  entries: RouteManifestEntry[]
  config: ResolvedConfig
  assets: BuildOutputAsset[]
}

function toRedirectAssetName(from: string, deploymentBase: string) {
  const routePath = toRedirectRoutePath(from, deploymentBase)
  return routePath === "" ? "index.html" : `${routePath}/index.html`
}

/** The URL path where the build serves a redirect page, below the deployment base. */
export function toRedirectSourcePath(from: string, deploymentBase: string): string {
  return `${deploymentBase}${toRedirectRoutePath(from, deploymentBase)}`
}

function toRedirectRoutePath(from: string, deploymentBase: string): string {
  // Public URLs include the deployment prefix; artifact paths start below it.
  // Authored redirect sources without that prefix already name artifact paths.
  const relative = from.startsWith(deploymentBase)
    ? from.slice(deploymentBase.length)
    : from === deploymentBase.slice(0, -1)
      ? ""
      : from
  return relative.replace(/^\//u, "").replace(/\/$/u, "")
}

function dedupeRedirects(redirects: Array<{ from: string; to: string }>) {
  const seen = new Set<string>()
  const deduped: Array<{ from: string; to: string }> = []

  for (const redirect of redirects) {
    const key = `${redirect.from}\n${redirect.to}`
    if (!seen.has(key)) {
      seen.add(key)
      deduped.push(redirect)
    }
  }

  return deduped
}

function escapeHtml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;")
}
