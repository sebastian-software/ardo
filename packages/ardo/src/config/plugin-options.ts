import type { ServerOptions, UserConfig } from "vite"

import type { ArdoPluginOptions } from "../vite/plugin-options"

import { suggestOptionName } from "./option-keys"

type Shape =
  | "array"
  | "boolean"
  | "false"
  | "object"
  | "object or array or true"
  | "object or false"
  | "string"

// The type check keeps this runtime boundary in sync when a public option is added.
const optionNames = {
  api: "object or array or true",
  routes: "false",
  content: "array",
  collections: "object",
  publication: "object",
  images: "object",
  icons: "false",
  routesDir: "string",
  title: "string",
  description: "string",
  titleSeparator: "string",
  base: "string",
  siteUrl: "string",
  outDir: "string",
  lang: "string",
  markdown: "object",
  sidebar: "object",
  metadata: "object",
  seo: "object",
  linkCheck: "object",
  navigation: "object",
  redirects: "array",
  trailingSlash: "boolean",
  validation: "object",
  versioning: "object or false",
  i18n: "object or false",
  openapi: "object",
  vite: "object",
  project: "object",
  buildTime: "string",
  buildHash: "string",
  sourceRoot: "string",
} satisfies Record<keyof ArdoPluginOptions, Shape>

/** Guides for the Ardo major line this package belongs to. */
const guideUrl = "https://ardo-docs.dev/v6/guide"

/** Options that earlier Ardo versions accepted, with the way to migrate each. */
const removedOptions: Record<string, string> = {
  brand: `The brand option moved into JSX. Pass colors as <ArdoRoot theme={{ color }} />, and import the logo: <ArdoRoot logo={logo} />. See ${guideUrl}/releases/upgrade-to-v6`,
  typedoc: `The typedoc option was removed. Configure api in ardo.config.ts instead; see ${guideUrl}/releases/migrate-from-typedoc`,
  srcDir: `The srcDir option was removed; it never changed where Ardo reads pages. Keep pages in app/routes/, or set routesDir. See ${guideUrl}/configuration#routesdir`,
  head: `The head option was removed; Ardo 6 renders no tags from it. Export meta from app/root.tsx or a route, typed as ArdoMetaFunction from ardo/runtime. See ${guideUrl}/configuration#head`,
  githubPages: `The githubPages option was removed. Set base: "/repo/" for a GitHub Pages project site. See ${guideUrl}/releases/upgrade-to-v6#configure-the-base-path-once`,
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
    if (name === "nav" || name === "themeConfig") {
      throw new Error(
        `[ardo] Unknown configuration option ${JSON.stringify(name)}. Define site navigation and theming in app/root.tsx with <ArdoRoot />.`
      )
    }
    const suggestion = suggestOptionName(name, Object.keys(optionNames))
    throw new Error(
      `[ardo] Unknown configuration option ${JSON.stringify(name)}.${suggestion == null ? "" : ` Did you mean ${JSON.stringify(suggestion)}?`}`
    )
  }
  assertArdoOptionShapes(options)
  return options
}

/** Validate containers before config resolution reads any values or runs generators. */
export function assertArdoOptionShapes(options: ArdoPluginOptions): void {
  const errors = Object.entries(optionNames).flatMap(([name, shape]) => {
    const value: unknown = Reflect.get(options, name)
    return value === undefined || matchesShape(value, shape)
      ? []
      : [shapeMessage(name, shape, value)]
  })
  const { base } = options
  if (typeof base === "string" && (!base.startsWith("/") || !base.endsWith("/"))) {
    errors.push('base must start and end with "/" (for example "/docs/").')
  }
  validateLocalizationShapes(options, errors)
  validateViteOptions(options.vite, errors)
  if (errors.length > 0) {
    throw new Error(`[ardo] Invalid config:\n${errors.map((error) => `- ${error}`).join("\n")}`)
  }
}

function shapeMessage(name: string, shape: Shape, value: unknown): string {
  if (name === "sidebar" && Array.isArray(value)) {
    return "sidebar must be an object. Define custom sidebar items in app/root.tsx with <ArdoRoot />."
  }
  if (name === "routes" && isObject(value) && "routesDir" in value) {
    return "routes.routesDir is not supported. Set the top-level routesDir option instead."
  }
  if (name === "sourceRoot") return "sourceRoot must be a non-empty directory path."
  if (shape === "false") return `${name} only accepts false.`
  return `${name} must be ${shape === "boolean" || shape === "string" ? "a" : "an"} ${shape}.`
}

function matchesShape(value: unknown, shape: Shape): boolean {
  switch (shape) {
    case "array":
      return Array.isArray(value)
    case "false":
      return value === false
    case "object":
      return isObject(value)
    case "object or array or true":
      return isObject(value) || Array.isArray(value) || value === true
    case "object or false":
      return isObject(value) || value === false
    case "boolean":
      return typeof value === "boolean"
    case "string":
      return typeof value === "string"
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function validateLocalizationShapes(
  { i18n, versioning }: ArdoPluginOptions,
  errors: string[]
): void {
  if (isObject(i18n)) {
    if (typeof i18n.defaultLocale !== "string")
      errors.push("i18n.defaultLocale must be a locale id string.")
    if (i18n.fallback !== undefined && i18n.fallback !== "defaultLocale")
      errors.push('i18n.fallback must be "defaultLocale".')
    if (i18n.prefixDefaultLocale !== undefined && typeof i18n.prefixDefaultLocale !== "boolean")
      errors.push("i18n.prefixDefaultLocale must be a boolean.")
    if (!Array.isArray(i18n.locales)) {
      errors.push(
        'i18n.locales must be an array of locale objects (for example [{ id: "en", label: "English" }]).'
      )
    } else if (
      i18n.locales.some(
        (locale: unknown) =>
          !isObject(locale) ||
          typeof locale.id !== "string" ||
          (locale.label !== undefined && typeof locale.label !== "string")
      )
    ) {
      errors.push(
        "i18n.locales entries must be objects with a string id and an optional string label."
      )
    }
  }
  if (isObject(versioning)) {
    if (typeof versioning.current !== "string")
      errors.push("versioning.current must be a version id string.")
    if (!Array.isArray(versioning.versions)) {
      errors.push(
        'versioning.versions must be an array of version objects (for example [{ id: "v1", path: "/v1/" }]).'
      )
    } else if (
      versioning.versions.some(
        (version: unknown) =>
          !isObject(version) ||
          typeof version.id !== "string" ||
          typeof version.path !== "string" ||
          (version.locales !== undefined && !isStringArray(version.locales)) ||
          (version.llms !== undefined && version.llms !== false && typeof version.llms !== "string")
      )
    ) {
      errors.push(
        "versioning.versions entries must be objects with string id and path fields with optional locale ids and an llms filename or false."
      )
    }
    if (versioning.directories !== undefined && !isStringArray(versioning.directories)) {
      errors.push("versioning.directories must be an array of route directory strings.")
    }
  }
}

function isStringArray(value: unknown): boolean {
  return Array.isArray(value) && value.every((item: unknown) => typeof item === "string")
}

// Vite plugins can extend the config. Only suggest a correction for unrecognized keys
// that are one edit away from a known Vite key.
const viteKeys = [
  "appType",
  "assetsInclude",
  "base",
  "build",
  "builder",
  "cacheDir",
  "clearScreen",
  "css",
  "customLogger",
  "define",
  "dev",
  "devtools",
  "envDir",
  "envPrefix",
  "environments",
  "esbuild",
  "experimental",
  "future",
  "html",
  "input",
  "isBundled",
  "json",
  "legacy",
  "logLevel",
  "mode",
  "optimizeDeps",
  "oxc",
  "plugins",
  "preview",
  "publicDir",
  "resolve",
  "root",
  "server",
  "ssr",
  "tsconfig",
  "worker",
] satisfies Array<keyof UserConfig>
const viteServerKeys = [
  "allowedHosts",
  "cors",
  "forwardConsole",
  "fs",
  "headers",
  "hmr",
  "host",
  "https",
  "middlewareMode",
  "open",
  "origin",
  "port",
  "proxy",
  "sourcemapIgnoreList",
  "strictPort",
  "warmup",
  "watch",
  "ws",
  "preTransformRequests",
  "perEnvironmentStartEndDuringDev",
  "perEnvironmentWatchChangeDuringDev",
  "hotUpdateEnvironments",
] satisfies Array<keyof ServerOptions>

function validateViteOptions(vite: ArdoPluginOptions["vite"], errors: string[]): void {
  if (!isObject(vite)) return
  errors.push(...viteTypos("vite", vite, viteKeys))
  if (vite.plugins !== undefined && !Array.isArray(vite.plugins))
    errors.push("vite.plugins must be an array of Vite plugins.")
  if (vite.server !== undefined && !isObject(vite.server))
    errors.push("vite.server must be an object.")
  if (isObject(vite.server)) errors.push(...viteTypos("vite.server", vite.server, viteServerKeys))
}

function viteTypos(prefix: string, value: Record<string, unknown>, known: string[]): string[] {
  return Object.keys(value).flatMap((key) => {
    if (known.includes(key)) return []
    const suggestion = suggestOptionName(key, known, 1)
    return suggestion == null
      ? []
      : [
          `${prefix} has unknown option ${JSON.stringify(key)}. Did you mean ${JSON.stringify(suggestion)}?`,
        ]
  })
}
