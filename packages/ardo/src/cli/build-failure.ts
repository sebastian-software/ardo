import type { Plugin } from "vite"

import path from "node:path"

import { isContentError } from "../markdown/content-error"
import { locateRouteDiagnostic, type RouteSourceMaps } from "../vite/route-diagnostic"

/**
 * Report a failed build by its causes: content errors at their source line, and other errors by
 * their file, position, and message, without the stack frames Rolldown's aggregate message
 * embeds. `--debug` still prints the original error.
 */
export function buildFailure(error: unknown, root: string, sourceMap?: RouteSourceMaps): unknown {
  const aggregate = viteBuildErrors(error)
  const errors = aggregate.map((cause) => locateRouteDiagnostic(cause, { sourceMap }))
  if (errors.length === 1 && errors[0] === error && !isContentError(error)) return error
  // The client and server builds often report the same error; the file keeps distinct ones apart.
  return new Error([...new Set(errors.map((cause) => describeCause(cause, root)))].join("\n"), {
    cause: error,
  })
}

type BuildDiagnostic = Error & {
  id?: unknown
  loc?: { file?: unknown; line?: unknown; column?: unknown }
  frame?: unknown
  plugin?: unknown
}

function describeCause(cause: unknown, root: string): string {
  if (!(cause instanceof Error)) return String(cause)
  const { id, loc, frame, plugin } = cause as BuildDiagnostic
  const file = typeof loc?.file === "string" ? loc.file : typeof id === "string" ? id : undefined
  const position =
    typeof loc?.line === "number" && typeof loc.column === "number"
      ? `:${loc.line}:${loc.column + 1}`
      : ""
  const where = file == null ? "" : `${displayPath(root, file)}${position} `
  // Ardo's own errors already say where they come from.
  const label =
    typeof plugin === "string" && !plugin.startsWith("ardo") && !cause.message.startsWith("[ardo]")
      ? `[plugin ${plugin}] `
      : ""
  const body = typeof frame === "string" && frame !== "" ? `\n${frame}` : ""
  return `${where}${label}${cause.message}${body}`
}

/** Absolute paths relative to the project root; a plugin's relative file name stays as it is. */
function displayPath(root: string, file: string): string {
  return path.isAbsolute(file) ? path.relative(root, file) : file
}

/**
 * Rolldown warns when plugin callbacks take much of a build. Most of that time is Ardo's own
 * route compilation, which authors cannot act on, so only `--verbose` and `--debug` builds show it.
 * A project that sets `checks.pluginTimings` itself keeps its setting.
 */
export function quietPluginTimings(): Plugin {
  return {
    name: "ardo:quiet-plugin-timings",
    apply: "build",
    config(config) {
      if (config.build?.rolldownOptions?.checks?.pluginTimings !== undefined) return
      return { build: { rolldownOptions: { checks: { pluginTimings: false } } } }
    },
  }
}

/** Rolldown's aggregate message embeds stacks, while its individual errors retain source fields. */
export function viteBuildErrors(error: unknown): unknown[] {
  if (
    error instanceof Error &&
    "errors" in error &&
    Array.isArray(error.errors) &&
    error.errors.length > 0
  ) {
    return error.errors as unknown[]
  }
  return [error]
}
