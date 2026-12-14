import type { NativeApiDocsConfig } from "../api/types"
import type { ArdoConfig } from "../config/types"
import type { CollectionsConfig } from "../config/collections"
import type { ContentSourceMapping } from "./content-sources"
import type { ArdoIconOptions } from "./icons"

export type SiteConfigOptions = Omit<
  ArdoPluginOptions,
  "api" | "collections" | "content" | "icons" | "routes" | "routesDir"
>

export type ArdoPluginOptions = {
  /** Generate native API documentation. Multiple projects need separate output directories. */
  api?: NativeApiDocsConfig | NativeApiDocsConfig[] | true
  /**
   * @deprecated Has no effect: Ardo always generates routes, and `routes: false` does not turn
   * that off. Set the top-level `routesDir` to change where routes live.
   */
  routes?: false
  /**
   * Materialize Markdown/MDX files from outside the routes directory into
   * generated route files. This is a narrow bridge until schema-backed content
   * collections land.
   */
  content?: ContentSourceMapping[]
  /** Schema-backed local Markdown/MDX collections that also materialize into routes. */
  collections?: CollectionsConfig
  /**
   * Ardo generates the lean favicon set recommended for modern websites:
   * /favicon.ico, /icon.svg, and /apple-touch-icon.png. Set `false` to skip it.
   * Any other value is rejected; pass your own icon to `ArdoRoot` instead.
   */
  icons?: ArdoIconOptions
  /**
   * Directory where routes are located.
   * @default "./app/routes"
   */
  routesDir?: string
} & Partial<ArdoConfig>
