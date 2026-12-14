import { getDefaultLocaleId } from "../config/i18n"
import { absoluteSiteUrl } from "../config/site-url"
import { getCurrentVersion } from "../config/versioning"
import type { LlmsConfig } from "../config/types"
import { resolveSectionLabel } from "../ui/section-kinds"
import { AGENT_SKILLS_INDEX_PATH } from "./agent-skills"
import type { LlmsExporter, LlmsScope } from "./llms-text"
import { toAbsoluteUrl } from "./route-identity"

export function appendIndexGuidance(lines: string[], { config, llms, options }: LlmsExporter) {
  const version = config.versioning === false ? undefined : getCurrentVersion(config.versioning)
  if (version != null) {
    const label =
      version.label == null || version.label === version.id
        ? version.id
        : `${version.label} (${version.id})`
    lines.push(`Current documentation version: ${label}.`, "")
  }
  if (options.skillsIndexPublished) {
    lines.push(
      `[Agent Skills index](${absoluteSiteUrl(AGENT_SKILLS_INDEX_PATH, config.siteUrl)})`,
      ""
    )
  }
  if (options.openApiSpecUrl !== undefined)
    lines.push(`[OpenAPI specification](${options.openApiSpecUrl})`, "")
  const details = llms.details?.trim()
  if (details) lines.push(details, "")
}

export function appendIndexLinks(lines: string[], scope: LlmsScope, exporter: LlmsExporter) {
  appendExtraLinks(lines, scope, exporter)
  appendRelatedExports(lines, scope, exporter)
  appendVersions(lines, exporter)
}

export function appendRelatedExports(lines: string[], scope: LlmsScope, exporter: LlmsExporter) {
  appendSharedReference(lines, scope, exporter)
  appendOtherLanguages(lines, scope, exporter)
}

export function scopedFile(folder: string, fileName: string) {
  return folder === "" ? fileName : `${folder}/${fileName}`
}

/** Keeps a title such as `Ranges [a, b)` inside its Markdown link text. */
export function escapeLinkText(text: string): string {
  return text.replaceAll(/[\\[\]]/gu, "\\$&")
}

/** Keeps a multi-line description on its index line, so it cannot add headings or links. */
export function oneLine(text: string): string {
  return text.replaceAll(/\s*[\r\n\u2028\u2029]+\s*/gu, " ").trim()
}

function appendExtraLinks(lines: string[], scope: LlmsScope, exporter: LlmsExporter): void {
  const { config, llms } = exporter
  const sections = llms.includeFull ? (scope.sections?.keys() ?? []) : []
  const more = (llms.links ?? []).filter((link) => !link.optional)
  const optional = (llms.links ?? []).filter((link) => link.optional)

  if (llms.includeFull || more.length > 0) {
    lines.push("## More", "")
    if (llms.includeFull) {
      const full = toAbsoluteUrl(scopedFile(scope.folder, llms.fullFileName), config)
      lines.push(`- [Full documentation](${full}): Complete documentation as one Markdown file.`)
    }
    for (const section of sections) {
      const folder = scopedFile(scope.folder, section)
      const full = toAbsoluteUrl(scopedFile(folder, llms.fullFileName), config)
      lines.push(formatLink({ title: `${resolveSectionLabel(section)} full text`, url: full }))
    }
    lines.push(...more.map((link) => formatLink(link)), "")
  }
  if (optional.length > 0)
    lines.push("## Optional", "", ...optional.map((link) => formatLink(link)), "")
}

function appendOtherLanguages(lines: string[], scope: LlmsScope, exporter: LlmsExporter): void {
  const { config, llms, locales } = exporter
  const defaultLocaleId = getDefaultLocaleId(config.i18n)
  const primary =
    config.i18n === false ? undefined : config.i18n.locales.find(({ id }) => id === defaultLocaleId)
  const languageExports =
    primary != null && !locales.includes(primary) ? [...locales, primary] : locales
  const links = languageExports
    .filter(({ id }) => id !== scope.localeId)
    .map(({ id, label }) => {
      const folder = id === defaultLocaleId ? "" : id
      const index = toAbsoluteUrl(scopedFile(folder, llms.indexFileName), config)
      const full = toAbsoluteUrl(scopedFile(folder, llms.fullFileName), config)
      const link = formatLink({ title: label ?? id, url: index })
      return llms.includeFull ? `${link} ([full text](${full}))` : link
    })
  if (links.length > 0) lines.push("## Other languages", "", ...links, "")
}

function appendSharedReference(lines: string[], scope: LlmsScope, exporter: LlmsExporter): void {
  if (!scope.sharedReference) return
  const { config, llms } = exporter
  lines.push(
    "## Shared reference",
    "",
    formatLink({
      title: "Default-language index",
      url: toAbsoluteUrl(llms.indexFileName, config),
      description: "Includes generated reference pages shared across languages.",
    }),
    ""
  )
}

function appendVersions(lines: string[], { config, llms }: LlmsExporter): void {
  if (config.versioning === false) return
  const { current, versions } = config.versioning
  const links = versions
    .filter(
      (version) =>
        version.path !== config.deploymentBase && (version.id === current || version.llms !== false)
    )
    .map((version) => {
      const file = version.id === current ? llms.indexFileName : version.llms
      return formatLink({
        title: version.label ?? version.id,
        url: toAbsoluteUrl(file || llms.indexFileName, {
          ...config,
          deploymentBase: version.path,
        }),
      })
    })
  if (links.length > 0) lines.push("## Versions", "", ...links, "")
}

function formatLink({ title, url, description }: NonNullable<LlmsConfig["links"]>[number]): string {
  const suffix = description == null ? "" : `: ${oneLine(description)}`
  const destination = /[()<>\s]/u.test(url)
    ? `<${url.replaceAll(">", "%3E").replaceAll("<", "%3C")}>`
    : url
  return `- [${escapeLinkText(oneLine(title))}](${destination})${suffix}`
}
