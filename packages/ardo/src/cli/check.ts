import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import { inspect } from "node:util"

import type { CliOutcome } from "./run"
import type {
  DiagnosticFinding,
  DiagnosticRuntime,
  ParsedDiagnosticArguments,
  ProjectSnapshot,
} from "./diagnostics"

import { missingSiteUrlNotice } from "../config/seo"
import { ARDO_CONFIG_NAMES, findProjectConfig, VITE_CONFIG_NAMES } from "./project-config"
import {
  createFinding,
  errorMessage,
  hasErrors,
  loadProjectSnapshot,
  readDiagnosticRequest,
  renderDiagnostics,
  toProjectPath,
} from "./diagnostics"

/**
 * `ardo check`: validate the config, routes, and page sources. Run the server renderer when a
 * page relies on custom MDX components, or build into temporary output to check links.
 */
export async function runCheckCommand(
  args: readonly string[],
  runtime: DiagnosticRuntime
): Promise<CliOutcome> {
  const request = readDiagnosticRequest("check", args, runtime)
  if (request.kind === "exit") return { type: "exit", code: request.code }

  const findings = [
    ...environmentFindings(process.versions.node, readArdoNodeEngine()),
    ...removedFileFindings(request.parsed.root),
    ...(await projectFindings(request.parsed, runtime)),
  ]
  runtime.stdout.write(renderDiagnostics("check", findings, request.parsed.format))
  return { type: "exit", code: hasErrors(findings) ? 1 : 0 }
}

const removedFiles = [
  "react-router.config.ts",
  "app/entry.server.tsx",
  "app/entry.client.tsx",
  "app/routes.ts",
  ".react-router/",
]

function removedFileFindings(root: string): DiagnosticFinding[] {
  return removedFiles
    .filter((file) => existsSync(path.join(root, file)))
    .map((file) =>
      createFinding({
        file,
        message:
          "Remove this Ardo 5 file or directory. See https://ardo-docs.dev/v6/en/guide/releases/upgrade-to-v6/#delete-the-removed-files",
        rule: "removed-file",
        severity: "warning",
      })
    )
}

/** Findings from the project: its config, then its pages. A config that fails to load is one finding. */
async function projectFindings(
  parsed: ParsedDiagnosticArguments,
  runtime: DiagnosticRuntime
): Promise<DiagnosticFinding[]> {
  let snapshot: ProjectSnapshot
  try {
    snapshot = await loadProjectSnapshot({
      config: parsed.config,
      prepareProjectConfig: runtime.prepareProjectConfig,
      root: parsed.root,
      stderr: runtime.stderr,
    })
  } catch (error) {
    logDebug(parsed, runtime, error)
    return [
      createFinding({
        file: await describeConfigFile(parsed),
        message: errorMessage(error),
        rule: "config",
        severity: "error",
      }),
    ]
  }
  const { pageFindings } = await import("./check-pages")
  const { findings, customComponents, needsBundle } = await pageFindings(snapshot, (error) =>
    logDebug(parsed, runtime, error)
  )
  if (!hasErrors(findings) && (parsed.links === true || needsBundle)) {
    const { checkSite } = await import("./check-site")
    findings.push(
      ...(await checkSite({
        snapshot,
        customComponents,
        links: parsed.links === true,
        runtime,
        debug: parsed.debug === true,
      }))
    )
  }
  const notice = missingSiteUrlNotice(snapshot.resolvedConfig)
  if (notice != null)
    findings.unshift(
      createFinding({
        file: await describeConfigFile(parsed),
        rule: "site-url",
        severity: "info",
        message: notice,
      })
    )
  return findings
}

/** Compare the running Node.js with `engines.node` in Ardo's package manifest. */
export function environmentFindings(
  nodeVersion: string,
  engineRange: string | undefined
): DiagnosticFinding[] {
  if (engineRange === undefined) return []
  const satisfied = satisfiesMinimumVersion(nodeVersion, engineRange)
  if (satisfied === undefined) {
    return [
      createFinding({
        file: ".",
        message: `Could not compare Node.js ${nodeVersion} with the engines.node range "${engineRange}". Only ">=" ranges are supported here.`,
        rule: "environment",
        severity: "warning",
      }),
    ]
  }
  if (satisfied) return []
  return [
    createFinding({
      file: ".",
      message: `Node.js ${nodeVersion} does not satisfy Ardo's engines.node "${engineRange}". Upgrade Node.js.`,
      rule: "environment",
      severity: "error",
    }),
  ]
}

/** `undefined` when the range is not a minimum-version (">=") range. */
export function satisfiesMinimumVersion(version: string, range: string): boolean | undefined {
  const minimum = /^>=\s*(\d+)(?:\.(\d+))?(?:\.(\d+))?$/u.exec(range.trim())
  if (minimum == null) return undefined
  const wanted = [minimum[1], minimum[2] ?? "0", minimum[3] ?? "0"].map(Number)
  const actual = version.replace(/^v/u, "").split(".").map(Number)
  for (const [index, required] of wanted.entries()) {
    const current = actual[index] ?? 0
    if (current !== required) return current > required
  }
  return true
}

/** The engines.node range declared by the installed Ardo package. */
function readArdoNodeEngine(): string | undefined {
  const packageJson: unknown = JSON.parse(
    readFileSync(new URL(import.meta.resolve("ardo/package.json")), "utf8")
  )
  if (typeof packageJson !== "object" || packageJson === null || !("engines" in packageJson)) {
    return undefined
  }
  const { engines } = packageJson
  if (typeof engines !== "object" || engines === null || !("node" in engines)) return undefined
  return typeof engines.node === "string" ? engines.node : undefined
}

/** The config file a config failure should name, relative to the project root. */
async function describeConfigFile({
  root,
  config,
}: Pick<ParsedDiagnosticArguments, "root" | "config">): Promise<string> {
  if (config !== undefined) return toProjectPath(root, path.resolve(root, config))
  const found = await findProjectConfig(root, [...ARDO_CONFIG_NAMES, ...VITE_CONFIG_NAMES])
  return found == null ? "." : toProjectPath(root, found)
}

function logDebug(parsed: ParsedDiagnosticArguments, runtime: DiagnosticRuntime, error: unknown) {
  if (parsed.debug === true) runtime.stderr.write(`${inspect(error)}\n`)
}
