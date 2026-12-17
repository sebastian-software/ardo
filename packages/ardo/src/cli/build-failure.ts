import type { Plugin } from "vite"

import path from "node:path"

import { isContentError } from "../markdown/content-error"
import { locateRouteDiagnostic, type RouteSourceMaps } from "../vite/route-diagnostic"

/**
 * Report a failed build by its causes: content errors at their source line, and other errors by
 * their message, without the stack frames Rolldown's aggregate message embeds. `--debug` still
 * prints the original error.
 */
export function buildFailure(error: unknown, root: string, sourceMap?: RouteSourceMaps): unknown {
  const aggregate = viteBuildErrors(error)
  const errors = aggregate.map((cause) => locateRouteDiagnostic(cause, { sourceMap }))
  if (errors.length === 1 && errors[0] === error && !isContentError(error)) return error
  const messages = errors.map((cause) => {
    if (isContentError(cause)) {
      const { loc, frame, message } = cause
      return `${path.relative(root, loc.file)}:${loc.line}:${loc.column + 1} ${message}\n${frame}`
    }
    if (!(cause instanceof Error)) return String(cause)
    const plugin = "plugin" in cause && typeof cause.plugin === "string" ? cause.plugin : undefined
    return plugin == null || cause.message.startsWith("[ardo]")
      ? cause.message
      : `[plugin ${plugin}] ${cause.message}`
  })
  return new Error([...new Set(messages)].join("\n"), { cause: error })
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
