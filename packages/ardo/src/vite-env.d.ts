/// <reference types="vite/client" />

declare const __BUILD_TIME__: string

declare module "virtual:ardo/config" {
  import type { ArdoConfig } from "./config/types"

  const config: ArdoConfig
  export default config
}

declare module "virtual:ardo/generated-sidebars" {
  import type { SidebarItem } from "./config/types"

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
  interface SearchDoc {
    id: string
    title: string
    pageTitle: string
    content: string
    excerpt: string
    path: string
    publicPath: string
    routePath: string
    anchor?: string
    headingHierarchy: string[]
    localeId?: string
    routeGroup?: string
    section?: string
    versionId?: string
  }
  const searchDocs: SearchDoc[]
  export default searchDocs
}

declare module "virtual:ardo/routes" {
  import type { ArdoRootModule, ArdoRouteEntry } from "./runtime/routing"

  /** `app/root.tsx`. */
  export const rootModule: ArdoRootModule
  /** Every page route, loaded lazily so each page gets its own chunk. Server-side only; the client entry imports `virtual:ardo/client-routes`. */
  export const routes: ArdoRouteEntry[]
}

declare module "virtual:ardo/client-routes" {
  import type { ArdoRootModule } from "./runtime/routing"

  /** `app/root.tsx`. */
  export const rootModule: ArdoRootModule
  /** The logical path of every route, in route table order; the client's link data. */
  export const paths: readonly string[]
}

declare module "virtual:ardo/page-loaders" {
  import type { ArdoPageLoaders } from "./runtime/routing"

  /** Lazy page imports keyed by route id; the client imports this only without a page URL. */
  const loaders: ArdoPageLoaders
  export default loaders
}

declare module "virtual:ardo/search-loaders" {
  import type searchDocs from "virtual:ardo/search-index"
  const loaders: Record<string, () => Promise<{ default: typeof searchDocs }>>
  export default loaders
}
