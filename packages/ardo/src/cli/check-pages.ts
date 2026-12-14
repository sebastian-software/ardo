import { readFile } from "node:fs/promises"
import path from "node:path"
import { transformWithOxc } from "vite"

import { isContentError } from "../markdown/content-error"
import { builtInMdxNames } from "../mdx/built-in-names"
import { resolveDiagnosticLevel } from "../vite/frontmatter-diagnostics"
import {
  createManifestEntry,
  createRouteManifestOptions,
  DYNAMIC_ROUTE_WARNING,
  isDynamicRouteFile,
  listRouteFiles,
  type RouteManifestEntry,
  type RouteManifestOptions,
} from "../vite/route-manifest"
import { scanRoutesSync } from "../vite/routes-core"
import { findLocalizedRouteDiagnostics, formatLocalizedRouteDiagnostics } from "../vite/i18n-routes"
import { inspectMdxRouteModule } from "../vite/mdx-compile"
import {
  createFinding,
  errorMessage,
  hasErrors,
  toProjectPath,
  toSeverity,
  type DiagnosticFinding,
  type ProjectSnapshot,
} from "./diagnostics"

const builtIns = new Set<string>(builtInMdxNames)

export async function pageFindings(snapshot: ProjectSnapshot, debug: (error: unknown) => void) {
  const options = createRouteManifestOptions(snapshot.resolvedConfig)
  const findings = routeScanFindings(snapshot, debug)
  const pages = []
  for (const file of await listRouteFiles(snapshot.routesDir)) {
    pages.push(await inspectPage(file, { options, snapshot, debug }))
  }
  findings.push(...pages.flatMap((page) => page.findings))
  const manifest = pages.flatMap((page) => (page.entry == null ? [] : [page.entry]))
  if (!hasErrors(findings)) findings.push(...translationFindings(snapshot, manifest))
  return {
    findings,
    customComponents: new Set(
      pages.flatMap((page) =>
        page.customComponentsFile == null ? [] : [page.customComponentsFile]
      )
    ),
    needsBundle: pages.some((page) => page.needsBundle),
  }
}

function routeScanFindings(snapshot: ProjectSnapshot, debug: (error: unknown) => void) {
  try {
    scanRoutesSync({ dir: snapshot.routesDir, rootDir: snapshot.routesDir })
    return []
  } catch (error) {
    debug(error)
    return [
      createFinding({
        file: toProjectPath(snapshot.root, snapshot.routesDir),
        message: errorMessage(error),
        rule: "routes",
        severity: "error",
      }),
    ]
  }
}

async function inspectPage(
  filePath: string,
  context: {
    options: RouteManifestOptions
    snapshot: ProjectSnapshot
    debug: (error: unknown) => void
  }
): Promise<{
  findings: DiagnosticFinding[]
  entry?: RouteManifestEntry
  customComponentsFile?: string
  needsBundle?: boolean
}> {
  const { options, snapshot, debug } = context
  const file = toProjectPath(snapshot.root, filePath)
  if (isDynamicRouteFile(path.relative(snapshot.routesDir, filePath))) {
    return {
      findings: [
        createFinding({
          file,
          message: DYNAMIC_ROUTE_WARNING,
          rule: "dynamic-route",
          severity: "warning",
        }),
      ],
    }
  }
  const findings: DiagnosticFinding[] = []
  try {
    const entry = await createManifestEntry(filePath, snapshot.routesDir, options)
    if (entry == null) return { findings }
    const source = await readFile(filePath, "utf8")
    findings.push(...frontmatterFindings(entry, { file, source, snapshot }))
    const page = await checkPageModule(filePath, source, snapshot.resolvedConfig)
    return {
      entry,
      findings,
      customComponentsFile: page.needsRuntimeComponents ? file : undefined,
      needsBundle: page.needsBundle || page.needsRuntimeComponents,
    }
  } catch (error) {
    debug(error)
    findings.push(
      createFinding({
        file,
        ...(isContentError(error)
          ? { line: error.loc.line, column: error.loc.column + 1, frame: error.frame }
          : {}),
        message: errorMessage(error),
        rule: "page",
        severity: "error",
      })
    )
    return { findings }
  }
}

function frontmatterFindings(
  entry: RouteManifestEntry,
  {
    file,
    source,
    snapshot,
  }: {
    file: string
    source: string
    snapshot: ProjectSnapshot
  }
) {
  return (entry.frontmatterDiagnostics ?? []).flatMap((diagnostic) => {
    const severity = toSeverity(
      resolveDiagnosticLevel(diagnostic.kind, snapshot.resolvedConfig.validation?.frontmatter)
    )
    return severity === undefined
      ? []
      : [
          createFinding({
            file,
            line: frontmatterFieldLine(source, diagnostic.field),
            message: diagnostic.message,
            rule: "frontmatter",
            severity,
          }),
        ]
  })
}

function translationFindings(snapshot: ProjectSnapshot, manifest: RouteManifestEntry[]) {
  const localized = findLocalizedRouteDiagnostics(manifest, snapshot.resolvedConfig)
  if (localized.length === 0) return []
  return [
    createFinding({
      file: toProjectPath(snapshot.root, snapshot.routesDir),
      message: `i18n requires a complete static route tree for every configured locale:\n${formatLocalizedRouteDiagnostics(localized)}`,
      rule: "i18n",
      severity: "error",
    }),
  ]
}

async function checkPageModule(
  file: string,
  source: string,
  config: ProjectSnapshot["resolvedConfig"]
) {
  if (file.endsWith(".tsx")) {
    await transformWithOxc(source, file, { lang: "tsx" })
    // Resolve imports and assets through the same Vite plugins as the site build.
    return { needsBundle: true, needsRuntimeComponents: false }
  }
  const result = inspectMdxRouteModule(
    {
      source,
      id: file,
      markdownConfig: config.markdown,
      format: file.endsWith(".mdx") ? "mdx" : "md",
    },
    config.images != null
  )
  await transformWithOxc(
    result.code,
    file,
    { jsx: { runtime: "automatic" }, lang: "jsx", sourceType: "module" },
    result.map
  )
  return {
    needsBundle: result.needsBundle,
    needsRuntimeComponents: result.runtimeComponents.some((name) => !builtIns.has(name)),
  }
}

/** The line that declares a frontmatter field, or undefined when the field is not written there. */
function frontmatterFieldLine(source: string, field: string): number | undefined {
  const lines = source.split(/\r?\n/u)
  if (lines[0]?.trimEnd() !== "---") return undefined
  const escaped = field.replaceAll(/[$()*+.?[\\\]^{|}]/gu, String.raw`\$&`)
  const declaration = new RegExp(`^${escaped}\\s*:`, "u")
  for (let index = 1; index < lines.length; index += 1) {
    const line = lines[index] ?? ""
    if (line.trimEnd() === "---") break
    if (declaration.test(line)) return index + 1
  }
  return undefined
}
