export type CollectionEntry<TData = Record<string, unknown>> = {
  data: TData
  sourcePath: string
}

export type CollectionDefinition<TData = Record<string, unknown>> = {
  /** Local Markdown/MDX file or directory, relative to the project root. */
  from: string
  /** Generated route prefix, relative to app/routes. */
  to: string
  /** Optional build-time parser for collection-specific frontmatter. */
  schema?: (data: Record<string, unknown>) => TData
}

export type CollectionsConfig = Record<string, CollectionDefinition<unknown>>

export function defineCollection<TData = Record<string, unknown>>(
  definition: CollectionDefinition<TData>
): CollectionDefinition<TData> {
  return definition
}

/**
 * Collection names and schema output types, for the `virtual:ardo/collections` registry.
 * A definition with no schema exposes the original frontmatter.
 */
export type CollectionData<Definitions extends CollectionsConfig> = {
  [Name in keyof Definitions]: CollectionOutput<Definitions[Name]>
}

type CollectionOutput<Definition extends CollectionDefinition<unknown>> =
  "schema" extends keyof Definition
    ? NonNullable<Definition["schema"]> extends never
      ? Record<string, unknown>
      : ReturnType<NonNullable<Definition["schema"]>>
    : Record<string, unknown>
