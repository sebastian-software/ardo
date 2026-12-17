import { realpathSync } from "node:fs"
import path from "node:path"

import { foldCase } from "../shared/case-fold"

import type { ArdoConfig } from "./types"

import { isLintRuleId, lintRuleIds } from "./lint-rules"

export function validateChecksConfig(config: ArdoConfig, errors: string[]): void {
  validateLintConfig(config, errors)
  validateFrontmatterConfig(config, errors)
  validateLinkCheckConfig(config, errors)
}

function validateLintConfig(config: ArdoConfig, errors: string[]): void {
  const lint = config.validation?.lint
  if (lint == null) return

  for (const [rule, level] of Object.entries(lint)) {
    if (!isLintRuleId(rule)) {
      errors.push(
        `validation.lint has unknown rule "${rule}". Use one of: ${lintRuleIds.join(", ")}.`
      )
    } else if (level !== "error" && level !== "warn" && level !== "ignore") {
      errors.push(`validation.lint.${rule} must be "error", "warn", or "ignore".`)
    }
  }
}

function validateFrontmatterConfig(config: ArdoConfig, errors: string[]): void {
  const frontmatter = config.validation?.frontmatter
  if (frontmatter == null) return

  validateDiagnosticLevel("validation.frontmatter.invalid", frontmatter.invalid, errors)
  validateDiagnosticLevel("validation.frontmatter.unknown", frontmatter.unknown, errors)
}

function validateDiagnosticLevel(option: string, level: unknown, errors: string[]): void {
  if (level != null && level !== "error" && level !== "warn" && level !== "ignore") {
    errors.push(`${option} must be "error", "warn", or "ignore".`)
  }
}

function validateLinkCheckConfig(config: ArdoConfig, errors: string[]): void {
  const linkCheck = config.linkCheck
  if (linkCheck == null || typeof linkCheck !== "object") return

  if (linkCheck.enabled != null && typeof linkCheck.enabled !== "boolean") {
    errors.push("linkCheck.enabled must be a boolean.")
  }
  if (linkCheck.level != null && linkCheck.level !== "error" && linkCheck.level !== "warn") {
    errors.push('linkCheck.level must be "error" or "warn".')
  }
}

type OutputDirectoryInput = {
  /** Vite's project root. */
  root: string
  /** Ardo's `outDir`, relative to the root. */
  outDir: string
  /** Vite's resolved public folder, or an empty string when it is disabled. */
  publicDir: string
  /** The absolute routes folder. */
  routesDir: string
}

/**
 * Vite copies the public folder into the output, and Ardo reads every file below the routes
 * folder. An output folder inside or around either one would carry each build into the next.
 * Folders are compared by their real paths, so links count, and with letter case folded, since a
 * case-insensitive file system treats `Public` and `public` as one folder.
 */
export function outputDirectoryErrors(input: OutputDirectoryInput): string[] {
  const outDir = path.resolve(input.root, input.outDir)
  const realOutDir = comparablePath(outDir)
  const folders = [
    { name: "public folder", path: input.publicDir === "" ? undefined : input.publicDir },
    { name: "routes folder", path: input.routesDir },
  ]
  const errors: string[] = []
  for (const folder of folders) {
    if (folder.path == null) continue
    const folderPath = path.resolve(input.root, folder.path)
    const relation = describeOverlap(realOutDir, comparablePath(folderPath))
    if (relation == null) continue
    errors.push(
      `outDir "${input.outDir}" (${outDir}) ${relation} the ${folder.name} (${folderPath}), so each build would pick up the previous build's output. Choose an outDir outside it, such as "build".`
    )
  }
  return errors
}

/** Throw the output folder problems in the same shape as other config errors. */
export function assertOutputDirectory(input: OutputDirectoryInput): void {
  const errors = outputDirectoryErrors(input)
  if (errors.length > 0) {
    throw new Error(`[ardo] Invalid config:\n${errors.map((error) => `- ${error}`).join("\n")}`)
  }
}

function describeOverlap(outDir: string, folder: string): string | undefined {
  if (outDir === folder) return "is"
  if (isInside(outDir, folder)) return "is inside"
  if (isInside(folder, outDir)) return "contains"
  return undefined
}

/**
 * The real path of a folder that may not exist yet: its nearest existing ancestor resolved
 * through links, followed by the missing names, with letter case folded.
 */
function comparablePath(folder: string): string {
  const missing: string[] = []
  for (let current = folder; ; current = path.dirname(current)) {
    try {
      return foldCase(path.join(realpathSync(current), ...missing))
    } catch {
      if (path.dirname(current) === current) return foldCase(folder)
      missing.unshift(path.basename(current))
    }
  }
}

function isInside(file: string, directory: string): boolean {
  const relative = path.relative(directory, file)
  return relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative)
}
