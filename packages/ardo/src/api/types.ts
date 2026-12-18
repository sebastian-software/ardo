import type { ApiLabels } from "./labels"

/** Experimental documentation extraction from compiler-generated declarations. */
export type DeclarationDocsConfig = {
  /** Public entry points ending in .d.ts, .d.mts, or .d.cts. */
  entryPoints: string[]
  /**
   * Output directory inside the supplied routes directory.
   * @default "api-reference"
   */
  out?: string
} & DeclarationExtractionOptions &
  ApiPageOptions

export type DeclarationExtractionOptions = {
  /** Declaration contents supplied by a compiler. These files need not exist on disk. */
  declarationFiles?: ReadonlyMap<string, string>
  /** Use the compiler's module resolution when extracting a source project. */
  resolveImport?: (file: string, request: string) => Promise<string | undefined>
  /**
   * Project directory used to locate installed packages when declaration output
   * is outside the project. Resolution first checks beside each declaration.
   */
  packageRoot?: string
  /**
   * Compiler lib declaration files selected by the project's compiler settings.
   * Header lib/path references are followed and global type declarations are
   * merged for inherited properties. Libraries do not become public API pages.
   */
  libFiles?: string[]
  /**
   * Import path of each entry point, in the same order, such as `"my-lib/ui"`.
   * Pages then show how to import the declaration.
   */
  importPaths?: ReadonlyArray<string | undefined>
}

/** Source API documentation using the native TypeScript compiler's async API. */
export type NativeApiDocsConfig = {
  /**
   * Source entry points, resolved relative to the current working directory.
   * Map import paths to files, such as `{ "my-lib/ui": "./src/ui/index.ts" }`,
   * and every page shows the import line, while the index groups by import path.
   */
  entryPoints: Record<string, string> | string[]
  /** TypeScript project configuration. Ardo applies declaration options in memory. */
  tsconfig: string
  /**
   * Directory inside the routes directory.
   * @default "api-reference"
   */
  out?: string
} & ApiPageOptions

/** Labels and title of generated pages. */
export type ApiPageOptions = {
  /** Title of the generated index. Defaults to the reference title for the locale. */
  title?: string
  /** Language of the generated labels. The Vite plugin can infer it from a localized output path. */
  locale?: string
  /** Override generated reference labels for this project. */
  labels?: Partial<ApiLabels>
}

/** Host filesystem changes to apply to the next compiler snapshot. */
export type NativeApiFileChanges = {
  changed?: string[]
  created?: string[]
  deleted?: string[]
  invalidateAll?: boolean
}

export type NativeApiExtraction = { watchFiles: string[] } & DeclarationProject
export type NativeApiDocsResult = { watchFiles: string[] } & DeclarationDocsResult

export type ApiComment = {
  description: string
  tags: Array<{ name: string; text: string }>
}

export type ApiParameter = {
  name: string
  type: string
  optional: boolean
  rest: boolean
  description: string
}

export type ApiSignature = {
  text: string
  parameters: ApiParameter[]
  returnType: string
  comment: ApiComment
}

export type ApiProperty = {
  name: string
  kind: "constructor" | "index" | "method" | "property"
  type: string
  optional: boolean
  readonly: boolean
  static: boolean
  /** An abstract class member that subclasses implement. */
  abstract?: boolean
  comment: ApiComment
  signatures: ApiSignature[]
}

export type ApiDeclaration = {
  /** Display name: the export name, or the local name of a default export. */
  name: string
  /** Export name when it differs from `name`, such as `default`. */
  exportName?: string
  /** Import path of the entry point that exports the declaration first, when configured. */
  importPath?: string
  /** Public namespace path containing a re-exported member. */
  namespace?: string[]
  /** Original entry point for a module namespace or one of its members. */
  namespaceEntryPoint?: string
  kind:
    "class" | "component" | "enum" | "function" | "interface" | "namespace" | "type" | "variable"
  signature: string
  comment: ApiComment
  signatures: ApiSignature[]
  properties: ApiProperty[]
  propertiesComplete: boolean
  /** Literal alternatives of a supported const-tuple numeric-index alias. */
  literalChoices?: string[]
  source: { file: string; line: number }
}

export type ApiExtractionDiagnostic = {
  file: string
  message: string
}

export type DeclarationProject = {
  items: ApiDeclaration[]
  diagnostics: ApiExtractionDiagnostic[]
  files: string[]
}

/** Navigation metadata written with generated API pages. */
export type ApiPageMetadata = { section: string; category?: string }

export type DeclarationDocsResult = {
  pages: Array<{
    path: string
    content: string
    frontmatter: {
      title: string
      /** Meta description; generated pages keep it out of the visible lede. */
      description?: string
      lede?: false
      sidebar_position?: number
      contentWidth?: "page"
      sidebar?: "leaf"
      _ardoApi?: ApiPageMetadata
    }
  }>
} & DeclarationProject
