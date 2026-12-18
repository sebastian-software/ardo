import type { Plugin } from "vite"

import { readFileSync } from "node:fs"
import { stripVTControlCharacters } from "node:util"

import { ContentError, isContentError } from "../markdown/content-error"

/** The source map of a compiled Markdown route, by its source file. */
export type RouteSourceMaps = (file: string) => { mappings: string } | undefined

export const ROUTE_SOURCE_MAPS_PLUGIN = "ardo:ferromark"

/** The route source maps Ardo's Markdown plugin recorded in this build, if it ran. */
export function readRouteSourceMaps(plugins: readonly Plugin[]): RouteSourceMaps | undefined {
  const api: unknown = plugins.find(({ name }) => name === ROUTE_SOURCE_MAPS_PLUGIN)?.api
  if (typeof api !== "object" || api === null || !("routeSourceMap" in api)) return undefined
  return typeof api.routeSourceMap === "function"
    ? (api.routeSourceMap as RouteSourceMaps)
    : undefined
}

type PluginOwner = { config: { plugins: readonly Plugin[] } }

/**
 * The route source maps of a builder. With `builder.sharedConfigBuild: false`, each environment
 * has its own Markdown plugin instance, which holds the maps of the modules it compiled.
 */
export function readBuilderRouteSourceMaps(builder: {
  config: PluginOwner["config"]
  environments: Record<string, PluginOwner | undefined>
}): RouteSourceMaps | undefined {
  const lookups = [builder, ...Object.values(builder.environments)]
    .map((owner) => (owner == null ? undefined : readRouteSourceMaps(owner.config.plugins)))
    .filter((lookup) => lookup != null)
  if (lookups.length === 0) return undefined
  return (file) => lookups.map((lookup) => lookup(file)).find((map) => map != null)
}

type LocatedError = Error & {
  loc: { file: string; line: number; column: number }
  exporter?: unknown
  frame?: unknown
}

/** Where an error points: a position, or only the import that failed in a file. */
type DiagnosticTarget = {
  file: string
  position?: { line: number; column: number }
  specifier?: string
}

/**
 * Rolldown reports a diagnostic in a Markdown or MDX route, such as an unresolved import, at its
 * position in the compiled module. Map it back to the authored file, with a frame of the source.
 * `mapped` says the position is already in the source, as Vite's dev server reports it.
 */
export function locateRouteDiagnostic(
  error: unknown,
  { sourceMap, mapped = false }: { sourceMap?: RouteSourceMaps; mapped?: boolean } = {}
): unknown {
  // Vite gives every dev error a frame, so only a build error with one is already located.
  if (!(error instanceof Error) || (!mapped && isContentError(error))) return error
  const target = diagnosticTarget(error)
  if (target == null) return error
  const { file, position, specifier } = target
  let source: string
  try {
    source = readFileSync(file, "utf8")
  } catch {
    return error
  }
  const map = mapped || position == null ? undefined : sourceMap?.(file)
  const sourcePosition =
    mapped || position == null
      ? position
      : map == null
        ? undefined
        : originalPosition(map.mappings, position.line, position.column)
  let offset =
    sourcePosition == null
      ? undefined
      : offsetOf(source, sourcePosition.line, sourcePosition.column)
  if (specifier != null && (offset == null || !lineAt(source, offset).includes(specifier))) {
    offset = findImportSpecifier(source, specifier) ?? offset
  }
  if (offset == null) return error
  return new ContentError({
    file,
    source,
    offset,
    message: diagnosticMessage(error.message),
    cause: error,
  })
}

/** The route file an error points into, with 0-based positions. */
function diagnosticTarget(error: Error): DiagnosticTarget | undefined {
  if (hasLocation(error)) {
    const located = error.loc.file.split("?", 1)[0] ?? error.loc.file
    if (!isRouteSource(located)) return undefined
    return {
      file: located,
      position: { line: error.loc.line - 1, column: error.loc.column },
      ...(typeof error.exporter === "string" ? { specifier: error.exporter } : {}),
    }
  }
  // Vite's module runner names only the import and the file when a page fails to load in dev.
  const load =
    /^Failed to load url (.+?) \(resolved id: .*?\) in (.+)\. Does the file exist\?$/su.exec(
      error.message
    )
  const file = load?.[2]?.split("?", 1)[0]
  if (load?.[1] == null || file == null || !isRouteSource(file)) return undefined
  return { file, specifier: load[1] }
}

function isRouteSource(file: string): boolean {
  return /\.mdx?$/u.test(file)
}

/**
 * Vite's dev server maps an error in a route back to its source line, but frames the compiled
 * module, and a page that fails to load in the module runner has no position at all. Frame the
 * authored file instead, for the terminal and the error overlay.
 */
export function frameRouteError(error: unknown): void {
  const located = locateRouteDiagnostic(error, { mapped: true })
  if (located === error || !isContentError(located) || !(error instanceof Error)) return
  Object.assign(error, {
    id: "id" in error && typeof error.id === "string" ? error.id : located.loc.file,
    loc: located.loc,
    frame: located.frame,
  })
}

function hasLocation(error: unknown): error is LocatedError {
  if (!(error instanceof Error) || !("loc" in error)) return false
  const { loc } = error
  return (
    typeof loc === "object" &&
    loc !== null &&
    "file" in loc &&
    typeof loc.file === "string" &&
    "line" in loc &&
    typeof loc.line === "number" &&
    "column" in loc &&
    typeof loc.column === "number"
  )
}

/** The first line of a Rolldown diagnostic, without its code, color, or the file it names. */
function diagnosticMessage(message: string): string {
  const [first = message] = stripVTControlCharacters(message).split("\n", 1)
  return first
    .replace(/^\[[A-Z_]+\] /u, "")
    .replace(/ in \S+\.mdx?$/u, "")
    .trim()
}

function lineAt(source: string, offset: number): string {
  const start = source.lastIndexOf("\n", offset - 1) + 1
  const end = source.indexOf("\n", offset)
  return source.slice(start, end === -1 ? undefined : end)
}

function offsetOf(source: string, line: number, column: number): number | undefined {
  let offset = 0
  for (let current = 0; current < line; current += 1) {
    const next = source.indexOf("\n", offset)
    if (next === -1) return undefined
    offset = next + 1
  }
  const end = source.indexOf("\n", offset)
  return offset + Math.min(column, (end === -1 ? source.length : end) - offset)
}

/**
 * The offset of `specifier` in the route's ESM. MDX reads a line as ESM only when it starts with
 * `import` or `export` at column 0 outside fenced code; the statement may continue on the following
 * lines, up to the blank line that ends its block. The specifier is the one after `from`, or
 * directly after `import`.
 */
function findImportSpecifier(source: string, specifier: string): number | undefined {
  const escaped = specifier.replaceAll(/[.*+?^${}()|[\]\\]/gu, "\\$&")
  const statements = new RegExp(
    `^(?:import|(?:import|export)\\b(?:(?!\\n[ \\t]*\\n)[\\s\\S])*?\\bfrom)[ \\t\\n]*(["'])${escaped}\\1`,
    "gmu"
  )
  const fences = fencedCode(source)
  const inFence = (offset: number) =>
    fences.some(({ start, end }) => offset >= start && offset < end)
  for (const match of source.matchAll(statements)) {
    const offset = match.index + match[0].length - specifier.length - 2
    if (!inFence(match.index) && !inFence(offset)) return offset
  }
  return undefined
}

/**
 * The ranges of fenced code blocks, also those opened on a list item; an unclosed fence runs to
 * the end of the file.
 */
function fencedCode(source: string): Array<{ start: number; end: number }> {
  const ranges: Array<{ start: number; end: number }> = []
  let open: { start: number; marker: string } | undefined
  let offset = 0
  for (const line of source.split("\n")) {
    if (open == null) {
      const marker = /^\s*(?:(?:[-*+>]|\d+[.)])\s+)*(`{3,}|~{3,})/u.exec(line)?.[1]
      if (marker != null) open = { start: offset, marker }
    } else {
      const marker = /^\s*(`{3,}|~{3,})\s*$/u.exec(line)?.[1]
      if (marker?.[0] === open.marker[0] && marker.length >= open.marker.length) {
        ranges.push({ start: open.start, end: offset + line.length })
        open = undefined
      }
    }
    offset += line.length + 1
  }
  if (open != null) ranges.push({ start: open.start, end: source.length })
  return ranges
}

/** Find the source position of a generated position, from a version 3 source map's mappings. */
export function originalPosition(
  mappings: string,
  line: number,
  column: number
): { line: number; column: number } | undefined {
  // Source positions are relative to the previous segment, across lines.
  const source = { line: 0, column: 0 }
  let found: { line: number; column: number } | undefined
  for (const [index, segments] of mappings
    .split(";")
    .slice(0, line + 1)
    .entries()) {
    for (const { generated, original } of decodeLine(segments, source)) {
      if (index === line && generated <= column) {
        found = { line: original.line, column: original.column + (column - generated) }
      }
    }
  }
  return found
}

function decodeLine(
  segments: string,
  source: { line: number; column: number }
): Array<{ generated: number; original: { line: number; column: number } }> {
  let generated = 0
  const decoded = []
  for (const segment of segments === "" ? [] : segments.split(",")) {
    const fields = decodeVlq(segment)
    generated += fields[0] ?? 0
    if (fields.length < 4) continue
    source.line += fields[2] ?? 0
    source.column += fields[3] ?? 0
    decoded.push({ generated, original: { ...source } })
  }
  return decoded
}

const base64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"

function decodeVlq(segment: string): number[] {
  const values: number[] = []
  let value = 0
  let shift = 0
  for (const character of segment) {
    const digit = base64.indexOf(character)
    value += (digit & 31) << shift
    if ((digit & 32) === 0) {
      values.push(value & 1 ? -(value >>> 1) : value >>> 1)
      value = 0
      shift = 0
    } else {
      shift += 5
    }
  }
  return values
}
