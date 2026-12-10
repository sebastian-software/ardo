import path from "node:path"
import { URL } from "node:url"

import type {
  AgentSkillsConfig,
  ArdoConfig,
  ContentSignalsConfig,
  ContentValidationConfig,
  DiagnosticLevel,
  DocumentationVersion,
  DocumentationVersioningConfig,
  FrontmatterValidationConfig,
  HeadConfig,
  I18nConfig,
  LinkCheckConfig,
  LlmsConfig,
  MarkdownConfig,
  MetadataConfig,
  NavigationConfig,
  OpenApiConfig,
  PageData,
  PageFrontmatter,
  ProjectMeta,
  RedirectConfig,
  ResolvedConfig,
  RobotsConfig,
  SeoConfig,
  SidebarConfig,
  SidebarItem,
  SitemapChangefreq,
  SitemapConfig,
  SocialLink,
  SponsorConfig,
  TOCItem,
} from "./types"

import { validateImagesConfig } from "./images"

import { resolveBuildMetadata, validateBuildMetadataConfig } from "./build-time"
import { resolveI18nConfig } from "./i18n"
import { validateNavigationConfig } from "./navigation"
import { validateOpenApiConfig } from "./openapi"
import { validateNestedOptionKeys } from "./option-keys"
import { resolveAgentDiscoveryUrl, validateAgentSkillsConfig, validateSitemapConfig } from "./seo"
import { resolveSourceRoot, validateSourceRootConfig } from "./source-root"
import { validateChecksConfig } from "./validation"
import { normalizeBasePath, resolveVersionedBase, resolveVersioningConfig } from "./versioning"

export type * from "../images/public-types"

export { type ArdoProjectConfigExport, defineArdoConfig } from "./project"
// The parameter type of defineArdoConfig and the option types it adds to ArdoConfig.
export type { NativeApiDocsConfig } from "../api/types"
export type { ArdoPluginOptions } from "../vite/plugin-options"
export type { CollectionsConfig } from "../vite/collections"
export type { ContentSourceMapping } from "../vite/content-sources"
export type * from "../publication/public-types"

export type {
  AgentSkillsConfig,
  ArdoConfig,
  ContentSignalsConfig,
  ContentValidationConfig,
  DiagnosticLevel,
  DocumentationVersion,
  DocumentationVersioningConfig,
  FrontmatterValidationConfig,
  HeadConfig,
  I18nConfig,
  LinkCheckConfig,
  LlmsConfig,
  MarkdownConfig,
  MetadataConfig,
  NavigationConfig,
  OpenApiConfig,
  PageData,
  PageFrontmatter,
  ProjectMeta,
  RedirectConfig,
  ResolvedConfig,
  RobotsConfig,
  SeoConfig,
  SidebarConfig,
  SidebarItem,
  SitemapChangefreq,
  SitemapConfig,
  SocialLink,
  SponsorConfig,
  TOCItem,
}

export const defaultMarkdownConfig: MarkdownConfig = {
  theme: {
    light: "github-light-default",
    dark: "github-dark-default",
  },
  lineNumbers: false,
  anchor: true,
  toc: {
    level: [2, 3],
  },
}

/**
 * Fills in defaults and validates an Ardo config. Ardo calls it during the build and reports
 * invalid options as one readable error.
 */
export function resolveConfig(config: ArdoConfig, root: string): ResolvedConfig {
  validateConfig(config)

  const srcDir = config.srcDir ?? "content"
  const contentDir = path.resolve(root, srcDir)
  const deploymentBase = config.base ?? "/"
  const versioning = resolveVersioningConfig(config.versioning, deploymentBase)
  const i18n = resolveI18nConfig(config.i18n)

  const normalizedBase = normalizeBasePath(deploymentBase)
  const siteUrl = config.siteUrl ?? ""
  const agentDiscoveryUrl = resolveAgentDiscoveryUrl({
    deploymentBase: normalizedBase,
    seo: config.seo ?? {},
    siteUrl,
  })

  return {
    title: config.title,
    description: config.description ?? "",
    titleSeparator: config.titleSeparator ?? " | ",
    base: resolveVersionedBase(deploymentBase, versioning),
    deploymentBase: normalizedBase,
    siteUrl,
    ...(config.images === undefined ? {} : { images: config.images }),
    ...(agentDiscoveryUrl === undefined ? {} : { agentDiscoveryUrl }),
    // buildTime and buildHash are present only when configured; otherwise Ardo uses the clock and Git.
    ...resolveBuildMetadata(config),
    ...trailingSlashSetting(config),
    ...resolveSourceRoot(config, root),
    srcDir,
    outDir: config.outDir ?? "build",
    lang: config.lang ?? "en",
    head: config.head ?? [],
    seo: config.seo ?? {},
    linkCheck: config.linkCheck ?? {},
    navigation: config.navigation ?? {},
    redirects: config.redirects ?? [],
    validation: config.validation ?? {},
    openapi: config.openapi,
    versioning,
    i18n,
    markdown: {
      ...defaultMarkdownConfig,
      ...config.markdown,
    },
    sidebar: config.sidebar ?? {},
    metadata: config.metadata ?? {},
    vite: config.vite,
    project: config.project ?? {},
    root,
    contentDir,
  }
}

/** Without a spelling, Ardo keeps its earlier mixed output. */
function trailingSlashSetting(config: ArdoConfig): Pick<ResolvedConfig, "trailingSlash"> {
  return config.trailingSlash === undefined ? {} : { trailingSlash: config.trailingSlash }
}

/** Each validator adds its problems to one list, so a config reports all of them at once. */
const configValidators: Array<(config: ArdoConfig, errors: string[]) => void> = [
  validateRemovedOptions,
  validateNestedOptionKeys,
  (config, errors) => validateImagesConfig(config.images, errors),
  validateBaseAndSiteUrl,
  validateTrailingSlash,
  validateBuildMetadataConfig,
  validateSourceRootConfig,
  validateVersioningConfig,
  validateI18nConfig,
  validateOpenApiConfig,
  validateSitemapConfig,
  validateAgentSkillsConfig,
  validateChecksConfig,
  validateNavigationConfig,
]

function validateConfig(config: ArdoConfig): void {
  const errors: string[] = []
  for (const validate of configValidators) validate(config, errors)

  if (errors.length > 0) {
    throw new Error(`[ardo] Invalid config:\n${errors.map((error) => `- ${error}`).join("\n")}`)
  }
}

function validateRemovedOptions(config: ArdoConfig, errors: string[]): void {
  if ("typedoc" in config)
    errors.push("The typedoc option was removed. Configure api in ardo() instead.")
}

function validateTrailingSlash(config: ArdoConfig, errors: string[]): void {
  if (config.trailingSlash !== undefined && typeof config.trailingSlash !== "boolean")
    errors.push("trailingSlash must be a boolean.")
}

function validateBaseAndSiteUrl(config: ArdoConfig, errors: string[]): void {
  if (config.base !== undefined && !isValidBasePath(config.base))
    errors.push('base must start and end with "/" (for example "/docs/").')
  if (config.siteUrl !== undefined && config.siteUrl !== "" && !isValidUrl(config.siteUrl))
    errors.push("siteUrl must be an absolute URL.")
}

function validateI18nConfig(config: ArdoConfig, errors: string[]): void {
  const i18n = config.i18n
  if (i18n == null || i18n === false) {
    return
  }

  validateLocaleId("i18n.defaultLocale", i18n.defaultLocale, errors)
  if (i18n.locales.length === 0) {
    errors.push("i18n.locales must contain at least one locale.")
    return
  }

  if (!validateLocaleEntries(i18n, errors)) {
    errors.push(`i18n.defaultLocale "${i18n.defaultLocale}" must match a locale id.`)
  }
}

function validateLocaleEntries(i18n: I18nConfig, errors: string[]): boolean {
  const ids = new Set<string>()
  let defaultFound = false
  for (const locale of i18n.locales) {
    validateLocaleId("i18n.locales entries", locale.id, errors)
    if (ids.has(locale.id)) {
      errors.push(`i18n.locales contains duplicate id "${locale.id}".`)
    }
    ids.add(locale.id)
    defaultFound ||= locale.id === i18n.defaultLocale
  }
  return defaultFound
}

function validateLocaleId(field: string, value: string, errors: string[]): void {
  if (value.trim() === "" || value.includes("/")) {
    errors.push(`${field} must be a non-empty locale id without slashes.`)
  }
}

function validateVersioningConfig(config: ArdoConfig, errors: string[]): void {
  const versioning = config.versioning
  if (versioning == null || versioning === false) {
    return
  }

  validateCurrentVersionId(versioning.current, errors)
  if (versioning.directories != null) {
    for (const directory of versioning.directories) {
      if (!/^[\w-]+(?:\/[\w-]+)*$/u.test(directory)) {
        errors.push(
          `versioning.directories must contain route directories such as "guide" or "api-reference", without globs or leading slashes: ${JSON.stringify(directory)}.`
        )
      }
    }
    if (versioning.rootRedirect === true) {
      errors.push(
        "versioning.rootRedirect cannot be enabled with directory-based versioning; the site root belongs to the current site."
      )
    }
  }
  if (hasNoVersions(versioning.versions, errors)) {
    return
  }

  validateVersionEntries(versioning, errors)
}

function validateCurrentVersionId(current: string, errors: string[]): void {
  if (current.trim() === "") {
    errors.push("versioning.current must be a non-empty version id.")
  }
}

function hasNoVersions(versions: DocumentationVersion[], errors: string[]) {
  if (versions.length > 0) {
    return false
  }

  errors.push("versioning.versions must contain at least one version.")
  return true
}

function validateVersionEntries(versioning: DocumentationVersioningConfig, errors: string[]): void {
  const ids = new Set<string>()
  let currentFound = false
  for (const version of versioning.versions) {
    validateVersionEntry(version, ids, errors)
    ids.add(version.id)
    currentFound ||= version.id === versioning.current
  }

  if (!currentFound) {
    errors.push(`versioning.current "${versioning.current}" must match a version id.`)
  }
}

function validateVersionEntry(
  version: DocumentationVersion,
  ids: Set<string>,
  errors: string[]
): void {
  if (version.id.trim() === "") {
    errors.push("versioning.versions entries must have a non-empty id.")
  }
  if (ids.has(version.id)) {
    errors.push(`versioning.versions contains duplicate id "${version.id}".`)
  }
  if (version.locales != null) {
    const localeIds = new Set<string>()
    for (const locale of version.locales) {
      validateLocaleId(`versioning.versions["${version.id}"].locales entries`, locale, errors)
      if (localeIds.has(locale))
        errors.push(
          `versioning.versions["${version.id}"].locales contains duplicate id "${locale}".`
        )
      localeIds.add(locale)
    }
  }
  if (!isValidBasePath(version.path)) {
    errors.push(`versioning.versions["${version.id}"].path must start and end with "/".`)
  }
}

function isValidBasePath(value: string): boolean {
  return value === "/" || (value.startsWith("/") && value.endsWith("/"))
}

function isValidUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return url.protocol === "http:" || url.protocol === "https:"
  } catch {
    return false
  }
}
