import type { ImagesConfig } from "../images/types"
import type { MarkdownConfig } from "./markdown"
import type {
  ArdoConfig,
  ContentSignalsConfig,
  ContentValidationConfig,
  DocumentationLocale,
  DocumentationVersion,
  DocumentationVersioningConfig,
  FrontmatterValidationConfig,
  I18nConfig,
  LinkCheckConfig,
  LlmsConfig,
  MetadataConfig,
  NavigationConfig,
  OpenApiConfig,
  RobotsConfig,
  SeoConfig,
  SidebarConfig,
  SitemapConfig,
} from "./types"

type KeyList<T> = Record<keyof Required<T>, true>

// Each list is type-checked against its config type, so a new option cannot be forgotten here.
const seoKeys = {
  llms: true,
  sitemap: true,
  robots: true,
  jsonLd: true,
  agentSkills: true,
  agentDiscovery: true,
} satisfies KeyList<SeoConfig>
const llmsKeys = {
  indexFileName: true,
  fullFileName: true,
  includeFull: true,
  pages: true,
  title: true,
  description: true,
  details: true,
  links: true,
  locales: true,
  sections: true,
} satisfies KeyList<LlmsConfig>
const sitemapKeys = {
  exclude: true,
  changefreq: true,
  priority: true,
} satisfies KeyList<SitemapConfig>
const robotsKeys = {
  allow: true,
  disallow: true,
  contentSignals: true,
} satisfies KeyList<RobotsConfig>
const contentSignalsKeys = {
  search: true,
  aiInput: true,
  aiTrain: true,
} satisfies KeyList<ContentSignalsConfig>
const agentSkillsKeys = { directory: true } satisfies KeyList<
  Exclude<SeoConfig["agentSkills"], false | undefined>
>
const linkCheckKeys = {
  checkAnchors: true,
  enabled: true,
  exclude: true,
  level: true,
} satisfies KeyList<LinkCheckConfig>
const navigationKeys = {
  viewTransitions: true,
  speculation: true,
  prefetchNavigation: true,
} satisfies KeyList<NavigationConfig>
const versioningKeys = {
  directories: true,
  current: true,
  versions: true,
  rootRedirect: true,
} satisfies KeyList<DocumentationVersioningConfig>
const versionKeys = {
  id: true,
  label: true,
  locales: true,
  path: true,
  llms: true,
} satisfies KeyList<DocumentationVersion>
const i18nKeys = {
  defaultLocale: true,
  fallback: true,
  prefixDefaultLocale: true,
  redirectUnlocalized: true,
  locales: true,
} satisfies KeyList<I18nConfig>
const localeKeys = { id: true, label: true, dir: true } satisfies KeyList<DocumentationLocale>
const validationKeys = {
  frontmatter: true,
  lint: true,
} satisfies KeyList<ContentValidationConfig>
const frontmatterKeys = {
  unknown: true,
  invalid: true,
} satisfies KeyList<FrontmatterValidationConfig>
const sidebarKeys = { sectionOrder: true } satisfies KeyList<SidebarConfig>
const metadataKeys = {
  image: true,
  ogType: true,
  twitterCard: true,
  twitterSite: true,
} satisfies KeyList<MetadataConfig>
const openApiKeys = { spec: true, out: true } satisfies KeyList<OpenApiConfig>
const imagesKeys = {
  widths: true,
  presets: true,
  provider: true,
  ferrisma: true,
  placeholder: true,
} satisfies KeyList<ImagesConfig>
// Ardo's own options plus the Ferromark options it passes through.
const markdownKeys = {
  theme: true,
  lineNumbers: true,
  mermaid: true,
  anchor: true,
  toc: true,
  allowLinkRefs: true,
  autolinkLiterals: true,
  blockquoteAttributions: true,
  bracketedSpans: true,
  callouts: true,
  cjkEmphasis: true,
  definitionLists: true,
  extendedAttributes: true,
  footnotes: true,
  guillemetDigraphs: true,
  headingAttributes: true,
  headingIdPrefix: true,
  headingOffset: true,
  highlight: true,
  imageAttributes: true,
  imageCaptions: true,
  inlineFootnotes: true,
  insertions: true,
  lineComments: true,
  math: true,
  mergedTableCells: true,
  passes: true,
  strikethrough: true,
  subscript: true,
  superscript: true,
  tableAttributes: true,
  tables: true,
  taskLists: true,
  typography: true,
} satisfies KeyList<MarkdownConfig>
const tocKeys = { level: true } satisfies KeyList<NonNullable<MarkdownConfig["toc"]>>
const mermaidKeys = { config: true } satisfies KeyList<
  Exclude<MarkdownConfig["mermaid"], boolean | undefined>
>

/** The known keys of an option object, the nested objects to check, or the shape of list entries. */
type KeySpec = {
  keys?: Record<string, true>
  children?: Record<string, KeySpec>
  items?: KeySpec
}

const nestedOptions: Partial<Record<keyof ArdoConfig, KeySpec>> = {
  seo: {
    keys: seoKeys,
    children: {
      llms: { keys: llmsKeys },
      sitemap: { keys: sitemapKeys },
      robots: { keys: robotsKeys, children: { contentSignals: { keys: contentSignalsKeys } } },
      agentSkills: { keys: agentSkillsKeys },
    },
  },
  linkCheck: { keys: linkCheckKeys },
  navigation: { keys: navigationKeys },
  sidebar: { keys: sidebarKeys },
  metadata: { keys: metadataKeys },
  openapi: { keys: openApiKeys },
  images: { keys: imagesKeys },
  validation: { keys: validationKeys, children: { frontmatter: { keys: frontmatterKeys } } },
  versioning: { keys: versioningKeys, children: { versions: { items: { keys: versionKeys } } } },
  i18n: { keys: i18nKeys, children: { locales: { items: { keys: localeKeys } } } },
  markdown: {
    keys: markdownKeys,
    children: { toc: { keys: tocKeys }, mermaid: { keys: mermaidKeys } },
  },
}

/**
 * Reports unknown keys in nested option objects, which TypeScript only catches in literal configs.
 * Values are checked elsewhere; this only looks at objects and skips anything else.
 */
export function validateNestedOptionKeys(config: ArdoConfig, errors: string[]): void {
  for (const [option, spec] of Object.entries(nestedOptions)) {
    errors.push(...collectUnknownKeys(option, config[option as keyof ArdoConfig], spec))
  }
}

function collectUnknownKeys(option: string, value: unknown, spec: KeySpec): string[] {
  const { items } = spec
  if (items !== undefined) {
    return Array.isArray(value)
      ? value.flatMap((item: unknown) => collectUnknownKeys(`${option}[]`, item, items))
      : []
  }
  if (value == null || typeof value !== "object" || Array.isArray(value)) return []

  const record = value as Record<string, unknown>
  const known = spec.keys ?? {}
  const errors = Object.keys(record)
    .filter((name) => !Object.hasOwn(known, name))
    .map((name) => unknownOptionMessage(option, name, Object.keys(known)))
  for (const [name, child] of Object.entries(spec.children ?? {})) {
    errors.push(...collectUnknownKeys(`${option}.${name}`, record[name], child))
  }
  return errors
}

function unknownOptionMessage(option: string, name: string, known: string[]): string {
  const suggestion = suggestOptionName(name, known)
  return `${option} has unknown option ${JSON.stringify(name)}.${suggestion == null ? "" : ` Did you mean ${JSON.stringify(suggestion)}?`}`
}

/** The closest known name within a few edits, ignoring case, if there is one. */
export function suggestOptionName(
  name: string,
  candidates: string[],
  limit = Math.max(2, Math.floor(name.length / 3))
): string | undefined {
  const lower = name.toLowerCase()
  let best: string | undefined
  let bestDistance = Infinity
  for (const candidate of candidates) {
    const distance = editDistance(lower, candidate.toLowerCase())
    if (distance <= limit && distance < bestDistance) {
      best = candidate
      bestDistance = distance
    }
  }
  return best
}

function editDistance(a: string, b: string): number {
  let twoRowsBack: number[] | undefined
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index)
  for (let i = 1; i <= a.length; i++) {
    const current = [i]
    for (let j = 1; j <= b.length; j++) {
      const substitution = (previous[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1)
      current[j] = Math.min((previous[j] ?? 0) + 1, (current[j - 1] ?? 0) + 1, substitution)
      // Two adjacent letters typed in reverse order count as one edit.
      if (twoRowsBack && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        current[j] = Math.min(current[j], twoRowsBack[j - 2] + 1)
      }
    }
    twoRowsBack = previous
    previous = current
  }
  return previous[b.length] ?? 0
}
