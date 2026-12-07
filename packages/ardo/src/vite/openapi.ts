import fs from "node:fs/promises"
import path from "node:path"
import { parse } from "yaml"

import type { OpenApiConfig } from "../config/types"

import { type GeneratedDoc, writeGeneratedDocs } from "../generated-docs"
import { prepareNativeMarkdown } from "../markdown/native-metadata"

type OpenApiDocument = {
  info?: { description?: string; title?: string; version?: string }
  openapi?: string
  paths?: Record<
    string,
    Record<string, Operation | Parameter[] | undefined> & { parameters?: Parameter[] }
  >
}

type Parameter = { description?: string; in?: string; name?: string; required?: boolean }

type Operation = {
  description?: string
  operationId?: string
  parameters?: Parameter[]
  responses?: Record<string, { description?: string }>
  summary?: string
  tags?: string[]
}

type CollectedOperation = { method: string; path: string; slug: string; tag: string } & Operation

const httpMethods = new Set(["delete", "get", "head", "options", "patch", "post", "put", "trace"])

export async function generateOpenApiDocs(input: {
  config: OpenApiConfig
  /** Rewrite only changed pages, for regeneration while the dev server watches them. */
  incremental?: boolean
  root: string
  routesDir: string
}): Promise<number> {
  const config = { out: "api", ...input.config }
  const document = await readOpenApiDocument(path.resolve(input.root, config.spec))
  if (!document.openapi?.startsWith("3.")) {
    throw new Error("[ardo] openapi.spec must contain an OpenAPI 3.0 or 3.1 document.")
  }

  const operations = collectOperations(document)
  const docs: GeneratedDoc[] = [
    {
      content: renderIndex(document, operations),
      frontmatter: { contentWidth: "page", title: document.info?.title ?? "API Reference" },
      path: "index.md",
    },
    ...operations.map((operation): GeneratedDoc => ({
      content: renderOperation(operation),
      frontmatter: { contentWidth: "page", title: `${operation.method} ${operation.path}` },
      path: `${operation.tag}/${operation.slug}.md`,
    })),
  ]
  await writeGeneratedDocs(
    {
      configKey: "openapi.out",
      incremental: input.incremental,
      out: config.out,
      outputDir: input.routesDir,
    },
    docs
  )
  return docs.length
}

async function readOpenApiDocument(filePath: string): Promise<OpenApiDocument> {
  const source = await fs.readFile(filePath, "utf8")
  const value: unknown = filePath.endsWith(".json") ? JSON.parse(source) : parse(source)
  if (typeof value !== "object" || value == null || Array.isArray(value)) {
    throw new Error("[ardo] openapi.spec must contain an object document.")
  }
  return value
}

function collectOperations(document: OpenApiDocument): CollectedOperation[] {
  const operations: CollectedOperation[] = []
  for (const [routePath, pathItem] of Object.entries(document.paths ?? {})) {
    for (const [method, operation] of Object.entries(pathItem)) {
      if (!httpMethods.has(method.toLowerCase()) || operation == null || Array.isArray(operation))
        continue
      const tag = operation.tags?.[0] ?? "endpoints"
      operations.push({
        ...operation,
        parameters: mergeParameters(pathItem.parameters ?? [], operation.parameters ?? []),
        method: method.toUpperCase(),
        path: routePath,
        slug: slugify(operation.operationId ?? `${method}-${routePath}`),
        tag: slugify(tag),
      })
    }
  }
  disambiguateSlugs(operations)
  // Code-unit order keeps the output independent of the build machine's locale.
  return operations.sort((left, right) => compareCodeUnits(pageKey(left), pageKey(right)))
}

function mergeParameters(
  pathParameters: Parameter[],
  operationParameters: Parameter[]
): Parameter[] {
  return [
    ...pathParameters.filter(
      (pathParameter) =>
        pathParameter.name == null ||
        pathParameter.in == null ||
        !operationParameters.some(
          (parameter) => parameter.name === pathParameter.name && parameter.in === pathParameter.in
        )
    ),
    ...operationParameters,
  ]
}

/**
 * Different operations can share a slug, such as `GET /pets/{petId}` and
 * `GET /pets/petId`. The first one in spec order keeps it, and later ones get
 * the next free numeric suffix, so every operation keeps its own page.
 */
function disambiguateSlugs(operations: CollectedOperation[]): void {
  const taken = new Set(operations.map((operation) => pageKey(operation)))
  const assigned = new Set<string>()
  for (const operation of operations) {
    if (assigned.has(pageKey(operation))) {
      const base = operation.slug
      let suffix = 2
      do operation.slug = `${base}-${suffix++}`
      while (taken.has(pageKey(operation)))
      taken.add(pageKey(operation))
    }
    assigned.add(pageKey(operation))
  }
}

function pageKey(operation: CollectedOperation): string {
  return `${operation.tag}/${operation.slug}`
}

function compareCodeUnits(left: string, right: string): number {
  if (left === right) return 0
  return left < right ? -1 : 1
}

function renderIndex(document: OpenApiDocument, operations: CollectedOperation[]): string {
  const title = document.info?.title ?? "API Reference"
  const groups = new Map<string, CollectedOperation[]>()
  for (const operation of operations) {
    const group = groups.get(operation.tag)
    if (group == null) groups.set(operation.tag, [operation])
    else group.push(operation)
  }
  return escapeSpecHtml(
    `# ${escapeHeading(title)}\n\n${document.info?.description ?? ""}\n\n${[...groups].map(([tag, items]) => `## ${tag}\n\n${items.map((item) => `- [${inlineCode(`${item.method} ${item.path}`)}](./${tag}/${item.slug})`).join("\n")}`).join("\n\n")}\n`
  )
}

function renderOperation(operation: CollectedOperation): string {
  const parametersList = operation.parameters ?? []
  const parameters =
    parametersList.length > 0
      ? `## Parameters\n\n${parametersList.map((parameter) => `- ${inlineCode(parameter.name ?? "")} (${oneLine(parameter.in ?? "")}${parameter.required ? ", required" : ""}): ${parameter.description ?? ""}`).join("\n")}\n`
      : ""
  const responses =
    operation.responses == null
      ? ""
      : `## Responses\n\n${Object.entries(operation.responses)
          .map(([status, response]) => `- ${inlineCode(status)}: ${response.description ?? ""}`)
          .join("\n")}\n`
  return escapeSpecHtml(
    `# ${escapeHeading(`${operation.method} ${operation.path}`)}\n\n${operation.summary ?? operation.description ?? ""}\n\n${parameters}\n${responses}`
  )
}

/** Render spec prose as Markdown, with raw HTML displayed as text. */
function escapeSpecHtml(page: string): string {
  const ranges = prepareNativeMarkdown(page, "md")
    .prepared.projectMarkdown()
    .diagnostics.filter(({ code }) => code === "raw-html-omitted")
  if (ranges.length === 0) return page

  const bytes = Buffer.from(page)
  const segments: string[] = []
  let offset = 0
  for (const { start, end } of ranges) {
    segments.push(bytes.toString("utf8", offset, start))
    segments.push(bytes.toString("utf8", start, end).replaceAll("<", "&lt;"))
    offset = end
  }
  segments.push(bytes.toString("utf8", offset))
  return segments.join("")
}

function oneLine(value: string): string {
  return value.replaceAll(/[\r\n\u2028\u2029]+/gu, " ")
}

function escapeHeading(value: string): string {
  const markdownPunctuation = "\\[]`*_~<>{}#$&!"
  return Array.from(oneLine(value), (character) =>
    markdownPunctuation.includes(character) ? `\\${character}` : character
  ).join("")
}

function inlineCode(value: string): string {
  const text = oneLine(value)
  let longestRun = 0
  for (const run of text.matchAll(/`+/gu)) longestRun = Math.max(longestRun, run[0].length)
  const delimiter = "`".repeat(longestRun + 1)
  const padding = /^[ `]|[ `]$/u.test(text) ? " " : ""
  return `${delimiter}${padding}${text}${padding}${delimiter}`
}

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .replaceAll(/[^a-z0-9]+/gu, "-")
      .replaceAll(/^-|-$/gu, "") || "endpoint"
  )
}
