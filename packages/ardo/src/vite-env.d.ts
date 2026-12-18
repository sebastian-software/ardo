/// <reference types="vite/client" />

// An ambient module can't import a relative path (TS2439), so these blocks use `import()` types.
/* oxlint-disable typescript/consistent-type-imports */

declare const __BUILD_TIME__: string

declare module "virtual:ardo/config" {
  const config: import("./config/types").SerializedClientConfig
  export default config
}

declare module "virtual:ardo/generated-sidebars" {
  type SidebarItem = import("./config/types").SidebarItem

  /**
   * Landing link of every generated section, keyed `section` or `locale:section`: its index page,
   * or else its first link. The section tabs need only these.
   */
  export const sections: Record<string, string>
  /** Every section's tree on the server; empty in the browser, which loads them per section. */
  export const sidebars: Record<string, SidebarItem[]>
  /** Browser: one lazily loaded module per section tree; empty on the server. */
  export const loaders: Record<string, () => Promise<{ default: SidebarItem[] }>>
}

declare module "virtual:ardo/search-index" {
  const searchDocs: Array<import("./vite/search-index").SearchDoc>
  export default searchDocs
}

declare module "virtual:ardo/routes" {
  /** `app/root.tsx`. */
  export const rootModule: import("./runtime/routing").LoadedRootModule
  /** Every page route, loaded lazily so each page gets its own chunk. Server-side only; the client entry imports `virtual:ardo/client-routes`. */
  export const routes: Array<import("./runtime/routing").ArdoRouteEntry>
}

declare module "virtual:ardo/client-routes" {
  /** `app/root.tsx`. */
  export const rootModule: import("./runtime/routing").LoadedRootModule
  /** The logical path of every route, in route table order; the client's link data. */
  export const paths: readonly string[]
}

declare module "virtual:ardo/page-loaders" {
  /** Lazy page imports keyed by route id; the client imports this only without a page URL. */
  const loaders: import("./runtime/routing").ArdoPageLoaders
  export default loaders
}

declare module "virtual:ardo/markdown-pages" {
  /** Pairs of public HTML and Markdown paths for generated documentation pages. */
  const markdownPages: ReadonlyArray<readonly [string, string]>
  export default markdownPages
}

declare module "virtual:ardo/search-loaders" {
  /** Each locale's headings, with loaders for its text shards. Tests may load complete records. */
  const loaders: Record<
    string,
    () => Promise<{
      default?: Array<import("./ui/components/search-index").SearchDoc>
      pages?: Array<import("./shared/search-text").SearchHeadingsPage>
      text?: Array<() => Promise<{ default: import("./shared/search-text").SearchTextShard }>>
    }>
  >
  export default loaders
}
