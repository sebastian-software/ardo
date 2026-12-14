/**
 * Ambient module declarations for Ardo virtual modules.
 *
 * These types are automatically available when importing from
 * `virtual:ardo/config` or `virtual:ardo/search-index`.
 *
 * To use, add to your tsconfig.json:
 * ```json
 * { "compilerOptions": { "types": ["ardo/virtual"] } }
 * ```
 *
 * Or add a triple-slash reference in any .d.ts file:
 * ```ts
 * /// <reference types="ardo/virtual" />
 * ```
 */

declare module "virtual:ardo/config" {
  import type { ArdoConfig } from "ardo"
  const config: ArdoConfig
  export default config
}

declare module "virtual:ardo/publication" {
  import type { Publication } from "ardo/config"
  export const publications: Record<string, Publication>
  const publication: Publication
  export default publication
}

declare module "virtual:ardo/search-index" {
  interface SearchDoc {
    id: string
    title: string
    content: string
    path: string
    section?: string
  }
  const searchDocs: SearchDoc[]
  export default searchDocs
}

declare module "virtual:ardo/collections" {
  import type { CollectionEntry } from "ardo/config"

  /** Extend with your collection names and schema output types. */
  export interface CollectionRegistry {}
  type CollectionName = Extract<keyof CollectionRegistry, string>
  type CollectionStore = [CollectionName] extends [never]
    ? Record<string, CollectionEntry[]>
    : { [Name in CollectionName]: CollectionEntry<CollectionRegistry[Name]>[] }

  export const collections: CollectionStore
  export function getCollection<Name extends CollectionName>(
    name: Name
  ): CollectionEntry<CollectionRegistry[Name]>[]
  export function getCollection<TData = Record<string, unknown>>(
    name: [CollectionName] extends [never] ? string : never
  ): CollectionEntry<TData>[]
  export default collections
}

declare module "*.mdx" {
  import type { ComponentType } from "ardo/react"
  import type { ArdoMDXComponents } from "ardo/mdx-provider"
  import type { PageFrontmatter, TOCItem } from "ardo"

  export const frontmatter: PageFrontmatter
  export const toc: TOCItem[]
  const component: ComponentType<{ components?: ArdoMDXComponents }>
  export default component
}

declare module "*.md" {
  import type { ComponentType } from "ardo/react"
  import type { ArdoMDXComponents } from "ardo/mdx-provider"
  import type { PageFrontmatter, TOCItem } from "ardo"

  export const frontmatter: PageFrontmatter
  export const toc: TOCItem[]
  const component: ComponentType<{ components?: ArdoMDXComponents }>
  export default component
}

declare module "*?ardo-image" {
  import type { PostImage } from "ardo"
  const image: PostImage
  export default image
}
