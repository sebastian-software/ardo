import type {
  ApiPageOptions,
  DeclarationDocsConfig,
  DeclarationDocsResult,
  DeclarationProject,
} from "./types"

import { resolveGeneratedDocsDirectory, writeGeneratedDocs } from "../generated-docs"
import { extractDeclarations } from "./extractor"
import { resolveApiLabels } from "./labels"
import { renderDeclarationDocs } from "./renderer-project"

/** Generate Markdown from existing declaration files. This does not run a compiler. */
export async function generateDeclarationDocs(
  config: DeclarationDocsConfig,
  routesDir: string
): Promise<DeclarationDocsResult> {
  const out = config.out ?? "api-reference"
  resolveGeneratedDocsDirectory(routesDir, out, "api.out")
  const project = await extractDeclarations(config.entryPoints, config)
  return writeDeclarationProject(project, config, routesDir)
}

export function renderDeclarationProject(
  project: DeclarationProject,
  config: ApiPageOptions & { out?: string }
): DeclarationDocsResult["pages"] {
  const labels = resolveApiLabels(config.locale, config.labels)
  const out = config.out ?? "api-reference"
  return renderDeclarationDocs(project.items, out, { title: config.title ?? labels.title, labels })
}

export async function writeDeclarationProject(
  project: DeclarationProject,
  config: ApiPageOptions & { out?: string },
  routesDir: string
): Promise<DeclarationDocsResult> {
  const pages = renderDeclarationProject(project, config)
  await writeDeclarationPages(pages, config.out, routesDir)
  return { ...project, pages }
}

export async function writeDeclarationPages(
  pages: DeclarationDocsResult["pages"],
  out: string | undefined,
  routesDir: string
): Promise<void> {
  await writeGeneratedDocs(
    { outputDir: routesDir, out: out ?? "api-reference", configKey: "api.out", incremental: true },
    pages
  )
}
