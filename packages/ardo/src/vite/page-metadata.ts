import { hasLinkTarget } from "../shared/link-target"
import type { PageFrontmatter } from "../config/types"
import type { RouteIdentity } from "./route-identity"
import { parsePageBanner } from "./page-banner"

import { normalizeLintFrontmatter } from "../config/lint-rules"
import { suggestOptionName } from "../config/option-keys"
import { isOutlineSetting } from "../markdown/toc"
import {
  booleanFrontmatterFields,
  describeFrontmatterValue,
  expectedFrontmatterValue,
  knownFrontmatterFields,
  stringFrontmatterFields,
} from "./page-frontmatter-fields"

export type PageMetadata = {
  localeId?: string
  publicPath: string
  routePath: string
  sourcePath: string
  versionId?: string
} & PageFrontmatter

export type PageFrontmatterMetadata = PageFrontmatter

export type PageMetadataDiagnostic = {
  column?: number
  field: string
  line?: number
  message: string
} & ({ kind: "invalid"; expected: string } | { kind: "unknown"; expected?: undefined })

export type PageMetadataValidationResult = {
  diagnostics: PageMetadataDiagnostic[]
  frontmatter: PageFrontmatterMetadata
}

const structuredFrontmatterNormalizers: Record<
  string,
  (value: unknown) => PageFrontmatterMetadata | undefined
> = {
  _ardoApi(value) {
    if (
      !isRecord(value) ||
      typeof value.section !== "string" ||
      (value.category !== undefined && typeof value.category !== "string")
    )
      return
    return {
      _ardoApi: {
        section: value.section,
        ...(value.category == null ? {} : { category: value.category }),
      },
    }
  },
  banner: normalizeBanner,
  contentWidth: (value) =>
    value === "reading" || value === "page" ? { contentWidth: value } : undefined,
  features: (value) => (isFeatures(value) ? { features: value } : undefined),
  hero: (value) => (isHero(value) ? { hero: value } : undefined),
  layout: normalizeLayout,
  lint: normalizeLintFrontmatter,
  next: normalizeNext,
  outline: (value) => (isOutlineSetting(value) ? { outline: value } : undefined),
  prev: normalizePrevious,
  redirectFrom: normalizeRedirectFrom,
  sidebar: normalizeSidebar,
  twitterCard: normalizeTwitterCard,
}

const knownFieldNames = [...knownFrontmatterFields]

export function toFrontmatterRecord(value: unknown): Record<string, unknown> {
  if (!isRecord(value)) {
    return {}
  }

  return { ...value }
}

export function parsePageFrontmatterMetadata(
  data: Record<string, unknown>
): PageFrontmatterMetadata {
  return validatePageFrontmatter(data).frontmatter
}

/**
 * Normalizes documented frontmatter and retains diagnostics instead of silently
 * dropping malformed values. Build consumers can choose whether diagnostics are
 * ignored, warnings, or errors without receiving untyped metadata.
 */
export function validatePageFrontmatter(
  data: Record<string, unknown>
): PageMetadataValidationResult {
  const diagnostics: PageMetadataDiagnostic[] = []
  const frontmatter: PageFrontmatterMetadata = {}

  for (const [field, value] of Object.entries(data)) {
    const unsupported = unsupportedFrontmatterField(field, data)
    if (unsupported != null) {
      diagnostics.push(unsupported)
      continue
    }

    const normalized = normalizeFrontmatterField(field, value)
    if (normalized == null) {
      diagnostics.push(invalidFrontmatterField(field, value))
      continue
    }

    if (field === "redirectFrom" && Array.isArray(value)) {
      diagnostics.push(...partialRedirectDiagnostics(value, normalized.redirectFrom?.length))
    }
    Object.assign(frontmatter, normalized)
  }

  return { diagnostics, frontmatter }
}

function unsupportedFrontmatterField(
  field: string,
  data: Record<string, unknown>
): PageMetadataDiagnostic | undefined {
  if (!knownFrontmatterFields.has(field)) {
    const suggestion = suggestOptionName(field, knownFieldNames)
    const hint = suggestion === undefined ? "" : ` Did you mean ${JSON.stringify(suggestion)}?`
    return { field, kind: "unknown", message: `Unknown field ${JSON.stringify(field)}.${hint}` }
  }
  // Only the publication pipeline reads `draft`; on a regular page it would hide nothing.
  if (field === "draft" && data._ardoPost == null)
    return {
      field,
      kind: "invalid",
      expected: "a publication post",
      message: `draft: expected a publication post, got ${describeFrontmatterValue(data.draft)} on a regular page. This page is published.`,
    }
  return undefined
}

export function createPageMetadata(input: {
  frontmatter: PageFrontmatterMetadata
  identity: RouteIdentity
  sourcePath: string
}): PageMetadata {
  return {
    ...input.frontmatter,
    ...(input.identity.versionId == null ? {} : { versionId: input.identity.versionId }),
    ...(input.identity.localeId == null ? {} : { localeId: input.identity.localeId }),
    sourcePath: input.sourcePath,
    routePath: input.identity.routePath,
    publicPath: input.identity.publicPath,
  }
}

function invalidFrontmatterField(field: string, value: unknown): PageMetadataDiagnostic {
  const expected = expectedFrontmatterValue(field)
  const parsed = field === "banner" ? parsePageBanner(value) : undefined
  const reason = parsed != null && "reason" in parsed ? ` (${parsed.reason})` : ""
  return {
    field,
    kind: "invalid",
    expected,
    message: `${field}: expected ${expected}, got ${describeFrontmatterValue(value)}${reason}.`,
  }
}

function normalizeFrontmatterField(
  field: string,
  value: unknown
): PageFrontmatterMetadata | undefined {
  if (field === "authors" || field === "tags")
    return Array.isArray(value) && value.every((entry) => typeof entry === "string")
      ? { [field]: value }
      : undefined
  if (field === "coverImage" || field === "images" || field === "_ardoPost")
    return isRecord(value) ? { [field]: value } : undefined
  return (
    normalizePrimitiveFrontmatterField(field, value) ??
    normalizeStructuredFrontmatterField(field, value)
  )
}

function normalizePrimitiveFrontmatterField(
  field: string,
  value: unknown
): PageFrontmatterMetadata | undefined {
  if (stringFrontmatterFields.has(field)) {
    return typeof value === "string" ? { [field]: value } : undefined
  }

  if (booleanFrontmatterFields.has(field)) {
    return typeof value === "boolean" ? { [field]: value } : undefined
  }

  if (field === "order") {
    return typeof value === "number" && Number.isFinite(value) ? { order: value } : undefined
  }

  return undefined
}

function normalizeStructuredFrontmatterField(
  field: string,
  value: unknown
): PageFrontmatterMetadata | undefined {
  if (!(field in structuredFrontmatterNormalizers)) return undefined
  return structuredFrontmatterNormalizers[field](value)
}

function normalizeBanner(value: unknown): PageFrontmatterMetadata | undefined {
  const parsed = parsePageBanner(value)
  return "banner" in parsed ? { banner: parsed.banner } : undefined
}

function normalizeLayout(value: unknown): PageFrontmatterMetadata | undefined {
  return value === "bare" || value === "default" ? { layout: value } : undefined
}

function normalizeSidebar(value: unknown): PageFrontmatterMetadata | undefined {
  if (value === "leaf" || typeof value === "boolean") return { sidebar: value }
  if (!isRecord(value)) return undefined
  const { label, badge } = value
  if (!isSidebarText(label) || !isSidebarText(badge) || (label == null && badge == null))
    return undefined
  return { sidebar: { ...(label == null ? {} : { label }), ...(badge == null ? {} : { badge }) } }
}

function isSidebarText(value: unknown): value is string | undefined {
  return value === undefined || (typeof value === "string" && value.trim() !== "")
}

function normalizeTwitterCard(value: unknown): PageFrontmatterMetadata | undefined {
  return value === "summary" || value === "summary_large_image" ? { twitterCard: value } : undefined
}

function normalizeNext(value: unknown): PageFrontmatterMetadata | undefined {
  return isPaginationLink(value) ? { next: value } : undefined
}

function normalizePrevious(value: unknown): PageFrontmatterMetadata | undefined {
  return isPaginationLink(value) ? { prev: value } : undefined
}

function invalidRedirectSegment(segment: string): boolean {
  const decoded = segment.replaceAll(/%([0-9a-f]{2})/giu, (_, hex: string) =>
    String.fromCharCode(Number.parseInt(hex, 16))
  )
  return decoded === "." || decoded === ".." || /[\s\p{Cc}\\/#?*:[\](){}!]/u.test(decoded)
}

function normalizeRedirectFrom(value: unknown): PageFrontmatterMetadata | undefined {
  const values = Array.isArray(value) ? value : [value]
  const redirectFrom = values.filter(
    (item): item is string =>
      typeof item === "string" &&
      /^\/(?!\/)(?:[\p{L}\p{N}._~/-]|%[0-9a-f]{2})*$/iu.test(item) &&
      !item.split("/").some((segment) => invalidRedirectSegment(segment))
  )
  if (redirectFrom.length === 0) return undefined
  return { redirectFrom }
}

function partialRedirectDiagnostics(
  values: unknown[],
  normalizedLength: number | undefined
): PageMetadataDiagnostic[] {
  if (normalizedLength === values.length) return []
  const invalidPath = values.find(
    (entry) => typeof entry === "string" && normalizeRedirectFrom(entry) == null
  )
  return invalidPath === undefined ? [] : [invalidFrontmatterField("redirectFrom", invalidPath)]
}

function isPaginationLink(value: unknown): value is NonNullable<PageFrontmatter["next"]> {
  return (
    value === false ||
    typeof value === "string" ||
    (isRecord(value) && typeof value.text === "string" && hasLinkTarget(value))
  )
}

function isHero(value: unknown): value is NonNullable<PageFrontmatter["hero"]> {
  if (!isRecord(value)) return false
  if (
    !isOptionalString(value.name) ||
    !isOptionalString(value.text) ||
    !isOptionalString(value.tagline)
  ) {
    return false
  }
  if (value.image !== undefined && !isHeroImage(value.image)) return false
  if (value.actions !== undefined && !isHeroActions(value.actions)) return false
  return true
}

function isHeroImage(value: unknown): boolean {
  return (
    typeof value === "string" ||
    (isRecord(value) && typeof value.light === "string" && typeof value.dark === "string")
  )
}

function isHeroActions(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.every(
      (action) =>
        isRecord(action) &&
        typeof action.text === "string" &&
        hasLinkTarget(action) &&
        (action.theme === undefined || action.theme === "alt" || action.theme === "brand")
    )
  )
}

function isFeatures(value: unknown): value is NonNullable<PageFrontmatter["features"]> {
  return (
    Array.isArray(value) &&
    value.every(
      (feature) =>
        isRecord(feature) &&
        typeof feature.title === "string" &&
        typeof feature.details === "string" &&
        isOptionalString(feature.icon) &&
        (hasLinkTarget(feature) || !("to" in feature || "href" in feature || "link" in feature)) &&
        isOptionalString(feature.linkText)
    )
  )
}

function isOptionalString(value: unknown): boolean {
  return value === undefined || typeof value === "string"
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value != null && !Array.isArray(value)
}
