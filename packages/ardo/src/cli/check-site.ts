import { mkdir, mkdtemp, rm } from "node:fs/promises"
import path from "node:path"
import { inspect } from "node:util"
import { createBuilder, createLogger, type Plugin } from "vite"

import { viteBuildErrors } from "./build-failure"

import { isContentError } from "../markdown/content-error"
import { readArdoProjectState } from "../vite/project-state"
import {
  locateRouteDiagnostic,
  readRouteSourceMaps,
  type RouteSourceMaps,
} from "../vite/route-diagnostic"
import { importBuiltServer, prerenderPage, PrerenderError } from "../vite/static-site"
import {
  createFinding,
  type DiagnosticFinding,
  type DiagnosticRuntime,
  errorMessage,
  type ProjectSnapshot,
  toProjectPath,
  withLogsOnStderr,
} from "./diagnostics"

type SiteCheck = {
  customComponents: ReadonlySet<string>
  debug: boolean
  links: boolean
  runtime: DiagnosticRuntime
  snapshot: ProjectSnapshot
}

export async function checkSite(options: SiteCheck): Promise<DiagnosticFinding[]> {
  const { snapshot, links, runtime } = options
  let output: string | undefined
  const build: BuildContext = {}
  try {
    // Keep external dependencies resolvable by the temporary ESM bundle under the project's root.
    const cache = path.join(snapshot.root, "node_modules", ".ardo")
    await mkdir(cache, { recursive: true })
    output = await mkdtemp(path.join(cache, "check-"))
    const directory = output
    return await withLogsOnStderr(runtime.stderr, () => bundleForCheck(directory, options, build))
  } catch (error) {
    if (options.debug) runtime.stderr.write(`${inspect(error)}\n`)
    return viteBuildErrors(error).map((cause) =>
      buildFinding(
        locateRouteDiagnostic(cause, { sourceMap: build.sourceMap }),
        links ? "links" : "page",
        snapshot.root
      )
    )
  } finally {
    if (output != null) await rm(output, { force: true, recursive: true })
  }
}

/** What a failed check build needs to point at the page source. */
type BuildContext = { sourceMap?: RouteSourceMaps }

async function bundleForCheck(
  directory: string,
  options: SiteCheck,
  context: BuildContext
): Promise<DiagnosticFinding[]> {
  const { snapshot, links } = options
  const builder = await createBuilder({
    root: snapshot.root,
    configFile: snapshot.configFile,
    customLogger: createLogger("silent"),
    logLevel: "silent",
    plugins: [temporaryOutput(directory)],
  })
  context.sourceMap = readRouteSourceMaps(builder.config.plugins)
  const { ssr, client } = builder.environments
  if (ssr == null || client == null) throw new Error("Ardo's build environments are missing.")
  if (!links) {
    await builder.build(ssr)
    return options.customComponents.size === 0 ? [] : checkCustomComponents(directory, options)
  }
  const state = readArdoProjectState(ssr.config.plugins)
  if (state != null)
    state.resolvedConfig.linkCheck = {
      ...state.resolvedConfig.linkCheck,
      enabled: true,
      level: "error",
    }
  await builder.buildApp()
  return []
}

async function checkCustomComponents(
  directory: string,
  { snapshot, customComponents, debug, runtime }: SiteCheck
) {
  const server = await importBuiltServer(path.join(directory, "server", "index.js"))
  const findings: DiagnosticFinding[] = []
  for (const route of server.routes.filter(({ id }) => customComponents.has(id))) {
    try {
      await prerenderPage(server, route.path, {
        base: snapshot.resolvedConfig.base,
        assets: () => ({ entry: "", modulePreloads: [], stylesheets: [] }),
      })
    } catch (error) {
      findings.push(buildFinding(error, "page", snapshot.root))
      if (debug) runtime.stderr.write(`${inspect(error)}\n`)
    }
  }
  return findings
}

function temporaryOutput(directory: string): Plugin {
  return {
    name: "ardo:check-output",
    enforce: "post",
    config: {
      order: "post",
      handler: () => ({
        build: { watch: null },
        environments: {
          client: { build: { outDir: path.join(directory, "client"), write: true, watch: null } },
          ssr: { build: { outDir: path.join(directory, "server"), write: true, watch: null } },
        },
      }),
    },
  }
}

function buildFinding(error: unknown, rule: string, root: string): DiagnosticFinding {
  const location = isContentError(error) ? error.loc : undefined
  const file =
    location?.file ??
    (error instanceof PrerenderError ? error.file : undefined) ??
    viteErrorFile(error)
  return createFinding({
    file: file == null ? "." : path.isAbsolute(file) ? toProjectPath(root, file) : file,
    line: location?.line,
    column: location == null ? undefined : location.column + 1,
    frame: isContentError(error) ? error.frame : undefined,
    message: errorMessage(error),
    rule,
    severity: "error",
  })
}

function viteErrorFile(error: unknown): string | undefined {
  return error instanceof Error && "id" in error && typeof error.id === "string"
    ? error.id
    : undefined
}
