/// <reference types="vite/client" />

// An ambient module can't import a relative path (TS2439), so these blocks use `import()` types.
/* oxlint-disable typescript/consistent-type-imports */

declare const __BUILD_TIME__: string

declare module "virtual:ardo/config" {
  const config: import("./config/types").SerializedClientConfig
  export default config
}

declare module "virtual:ardo/generated-sidebars" {
  const sidebars: Record<string, Array<import("./config/types").SidebarItem>>
  export default sidebars
  /** Index-page route per section folder that has one, keyed like the sidebars. */
  export const sectionIndexes: Record<string, string>
}

declare module "virtual:ardo/search-index" {
  const searchDocs: Array<import("./vite/search-index").SearchDoc>
  export default searchDocs
}

declare module "virtual:ardo/routes" {
  /** `app/root.tsx`. */
  export const rootModule: import("./runtime/routing").ArdoRootModule
  /** Every page route, loaded lazily so each page gets its own chunk. Server-side only; the client entry imports `virtual:ardo/client-routes`. */
  export const routes: Array<import("./runtime/routing").ArdoRouteEntry>
}

declare module "virtual:ardo/client-routes" {
  /** `app/root.tsx`. */
  export const rootModule: import("./runtime/routing").ArdoRootModule
  /** The logical path of every route, in route table order; the client's link data. */
  export const paths: readonly string[]
}

declare module "virtual:ardo/page-loaders" {
  /** Lazy page imports keyed by route id; the client imports this only without a page URL. */
  const loaders: import("./runtime/routing").ArdoPageLoaders
  export default loaders
}

declare module "virtual:ardo/search-loaders" {
  import type searchDocs from "virtual:ardo/search-index"
  const loaders: Record<string, () => Promise<{ default: typeof searchDocs }>>
  export default loaders
}
