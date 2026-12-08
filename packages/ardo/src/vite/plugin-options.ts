import type { NativeApiDocsConfig } from "../api/types"
import type { ArdoConfig } from "../config/types"
import type { CollectionsConfig } from "./collections"
import type { ContentSourceMapping } from "./content-sources"
import type { ArdoIconOptions } from "./icons"
import type { ArdoRoutesPluginOptions } from "./routes-plugin"

export type SiteConfigOptions = Omit<
  ArdoPluginOptions,
  "api" | "collections" | "content" | "icons" | "routes" | "routesDir" | "styles"
>

export type ArdoPluginOptions = {
  /** Generate native API documentation. Multiple projects need separate output directories. */
  api?: NativeApiDocsConfig | NativeApiDocsConfig[] | true
  /** Options for the routes generator plugin */
  routes?: ArdoRoutesPluginOptions | false
  /**
   * Materialize Markdown/MDX files from outside the routes directory into
   * generated route files. This is a narrow bridge until schema-backed content
   * collections land.
   */
  content?: ContentSourceMapping[]
  /** Schema-backed local Markdown/MDX collections that also materialize into routes. */
  collections?: CollectionsConfig
  /**
   * Generate the lean favicon set recommended for modern websites:
   * /favicon.ico, /icon.svg, and /apple-touch-icon.png.
   *
   * @default true
   */
  icons?: ArdoIconOptions
  /**
   * `false` leaves out Ardo's stylesheet, together with its `ardo` cascade layer. For a site
   * whose own `app/root.tsx` and CSS style every page; Ardo's components render unstyled.
   *
   * @default true
   */
  styles?: false
  /**
   * Directory where routes are located.
   * @default "./app/routes"
   */
  routesDir?: string
} & Partial<ArdoConfig>
