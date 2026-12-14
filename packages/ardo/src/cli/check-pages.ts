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
    findings.push(...frontmatterFindings(entry, file, snapshot))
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

function frontmatterFindings(entry: RouteManifestEntry, file: string, snapshot: ProjectSnapshot) {
  return (entry.frontmatterDiagnostics ?? []).flatMap((diagnostic) => {
    const severity = toSeverity(
      resolveDiagnosticLevel(
        diagnostic.kind,
        snapshot.resolvedConfig.validation?.frontmatter,
        "warn"
      )
    )
    return severity === undefined
      ? []
      : [
          createFinding({
            file,
            line: diagnostic.line,
            column: diagnostic.column,
            expected: diagnostic.expected,
            message: diagnostic.message,
            rule: "frontmatter",
            severity,
          }),
        ]
  })
}

function translationFindings(snapshot: ProjectSnapshot, manifest: RouteManifestEntry[]) {
  const localized = findLocalizedRouteDiagnostics(manifest, snapshot.resolvedConfig)
  const missing = localized.filter((entry) => !entry.fallback)
  const fallbacks = localized.filter((entry) => entry.fallback)
  const file = toProjectPath(snapshot.root, snapshot.routesDir)
  const findings = []
  if (missing.length > 0) {
    findings.push(
      createFinding({
        file,
        message: `i18n requires a complete static route tree for every configured locale:\n${formatLocalizedRouteDiagnostics(missing)}`,
        rule: "i18n",
        severity: "error",
      })
    )
  }
  if (fallbacks.length > 0) {
    findings.push(
      createFinding({
        file,
        message: `i18n will render the default locale for these routes:\n${formatLocalizedRouteDiagnostics(fallbacks)}`,
        rule: "i18n",
        severity: "warning",
      })
    )
  }
  return findings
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
