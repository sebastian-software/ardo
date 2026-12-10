import type { ArdoPluginOptions } from "../vite/plugin-options"

// The type check keeps this runtime boundary in sync when a public option is added.
const optionNames = {
  api: true,
  routes: true,
  content: true,
  collections: true,
  publication: true,
  images: true,
  icons: true,
  routesDir: true,
  title: true,
  description: true,
  titleSeparator: true,
  base: true,
  siteUrl: true,
  outDir: true,
  lang: true,
  markdown: true,
  sidebar: true,
  metadata: true,
  seo: true,
  linkCheck: true,
  navigation: true,
  redirects: true,
  trailingSlash: true,
  validation: true,
  versioning: true,
  i18n: true,
  openapi: true,
  vite: true,
  project: true,
  buildTime: true,
  buildHash: true,
  sourceRoot: true,
} satisfies Record<keyof ArdoPluginOptions, true>

/** Guides for the Ardo major line this package belongs to. */
const guideUrl = "https://ardo-docs.dev/v6/guide"

/** Options that earlier Ardo versions accepted, with the way to migrate each. */
const removedOptions: Record<string, string> = {
  brand: `The brand option moved into JSX. Pass colors as <ArdoRoot theme={{ color }} />, and import the logo: <ArdoRoot logo={logo} />. See ${guideUrl}/releases/upgrade-to-v6`,
  typedoc: `The typedoc option was removed. Configure api in ardo.config.ts instead; see ${guideUrl}/releases/migrate-from-typedoc`,
  srcDir: `The srcDir option was removed; it never changed where Ardo reads pages. Keep pages in app/routes/, or set routesDir. See ${guideUrl}/configuration#routesdir`,
  head: `The head option was removed; Ardo 6 renders no tags from it. Export meta from app/root.tsx or a route, typed as ArdoMetaFunction from ardo/runtime. See ${guideUrl}/configuration#head`,
}

/**
 * Migration messages for removed options and for `icons` values other than `false`, without the
 * `[ardo]` prefix. JavaScript configs reach Ardo without the type checks that reject them.
 */
export function findRemovedOptions(options: object): string[] {
  const messages = Object.entries(removedOptions)
    .filter(([name]) => name in options)
    .map(([, message]) => message)
  const { icons } = options as { icons?: unknown }
  if (icons !== undefined && icons !== false) {
    messages.push(
      `The icons option only accepts false; icons.source is gone. Pass your own icon to ArdoRoot as an imported file: <ArdoRoot icon={icon} />. See ${guideUrl}/theming#colors-logo-and-favicon`
    )
  }
  return messages
}

/** JavaScript configs and computed exports need the same spelling checks as TS literals. */
export function validateArdoOptionNames(options: ArdoPluginOptions): ArdoPluginOptions {
  const [removed] = findRemovedOptions(options)
  if (removed !== undefined) throw new Error(`[ardo] ${removed}`)
  for (const name of Object.keys(options)) {
    if (Object.hasOwn(optionNames, name)) continue
    const suggestion = Object.keys(optionNames).find(
      (candidate) => candidate.toLowerCase() === name.toLowerCase()
    )
    throw new Error(
      `[ardo] Unknown configuration option ${JSON.stringify(name)}.${suggestion == null ? "" : ` Did you mean ${JSON.stringify(suggestion)}?`}`
    )
  }
  return options
}
