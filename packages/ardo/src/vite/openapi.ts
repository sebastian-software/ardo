import fs from "node:fs/promises"
import path from "node:path"
import { parse } from "yaml"

import { absoluteSiteUrl } from "../config/site-url"
import type { OpenApiConfig } from "../config/types"

import { type GeneratedDoc, writeGeneratedDocs } from "../generated-docs"
import { normalizeBasePath } from "../shared/url"
import { prepareNativeMarkdown } from "../markdown/native-metadata"
import { createRefResolver, type Reference, type RefResolver } from "./openapi-refs"
import { readContentSchema, type OpenApiContent } from "./openapi-schemas"
import { createTagSlugger, disambiguateSlugs, pageKey, slugify } from "./openapi-slugs"

type OpenApiDocument = {
  components?: Record<string, unknown>
  info?: { description?: string; title?: string; version?: string }
  openapi?: string
  paths?: Record<
    string,
    Record<string, RawOperation | Array<Parameter | Reference> | undefined> & {
      parameters?: Array<Parameter | Reference>
    }
  >
}

type Parameter = { description?: string; in?: string; name?: string; required?: boolean }

type RequestBody = { content?: OpenApiContent; description?: string; required?: boolean }

type Response = { content?: OpenApiContent; description?: string }

type RawOperation = {
  description?: string
  operationId?: string
  parameters?: Array<Parameter | Reference>
  requestBody?: Reference | RequestBody
  responses?: Record<string, Reference | Response>
  summary?: string
  tags?: string[]
}

type Operation = {
  parameters: Parameter[]
  requestBody?: RequestBody
  responses?: Record<string, Response | undefined>
} & Omit<RawOperation, "parameters" | "requestBody" | "responses">

type CollectedOperation = {
  method: string
  path: string
  slug: string
  /** The tag's folder slug. */
  tag: string
  /** The tag as written in the spec, for headings. */
  tagName: string
} & Operation

const httpMethods = new Set(["delete", "get", "head", "options", "patch", "post", "put", "trace"])

export type OpenApiSpecFile = "openapi.json" | "openapi.yaml"
export type OpenApiSpecAsset = { fileName: OpenApiSpecFile; source: string }

export function openApiSpecMediaType(fileName: OpenApiSpecFile): string {
  return fileName === "openapi.json" ? "application/json" : "application/yaml"
}

export async function generateOpenApiDocs(input: {
  config: OpenApiConfig
  /** Rewrite only changed pages, for regeneration while the dev server watches them. */
  incremental?: boolean
  root: string
  routesDir: string
}): Promise<{ pageCount: number; spec: OpenApiSpecAsset }> {
  const config = { out: "api", ...input.config }
  const fileName =
    path.extname(config.spec).toLowerCase() === ".json" ? "openapi.json" : "openapi.yaml"
  const source = await fs.readFile(path.resolve(input.root, config.spec), "utf8")
  const document = parseOpenApiDocument(source, fileName)
  if (!document.openapi?.startsWith("3.")) {
    throw new Error("[ardo] openapi.spec must contain an OpenAPI 3.0 or 3.1 document.")
  }

  const resolver = createRefResolver(document)
  const operations = collectOperations(document, resolver)
  const docs: GeneratedDoc[] = [
    {
      content: renderIndex(document, operations, { out: config.out, specFile: fileName }),
      frontmatter: { contentWidth: "page", title: document.info?.title ?? "API Reference" },
      path: "index.md",
    },
    ...operations.map((operation): GeneratedDoc => ({
      content: renderOperation(operation, resolver),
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
  return { pageCount: docs.length, spec: { fileName, source } }
}

function parseOpenApiDocument(source: string, fileName: OpenApiSpecFile): OpenApiDocument {
  const value: unknown = fileName === "openapi.json" ? JSON.parse(source) : parse(source)
  if (typeof value !== "object" || value == null || Array.isArray(value)) {
    throw new Error("[ardo] openapi.spec must contain an object document.")
  }
  return value
}

function collectOperations(document: OpenApiDocument, resolver: RefResolver): CollectedOperation[] {
  const operations: CollectedOperation[] = []
  const tagSlug = createTagSlugger()
  for (const [routePath, pathItem] of Object.entries(document.paths ?? {})) {
    for (const [method, operation] of Object.entries(pathItem)) {
      if (!httpMethods.has(method.toLowerCase()) || operation == null || Array.isArray(operation))
        continue
      const tag = operation.tags?.[0] ?? "endpoints"
      const where = `${method.toUpperCase()} ${routePath}`
      const resolveParameters = (parameters: Array<Parameter | Reference> | undefined) =>
        (parameters ?? []).flatMap((parameter) => {
          const resolved = resolver.resolve<Parameter>(parameter, `${where} parameter`)
          return resolved == null ? [] : [resolved]
        })
      operations.push({
        ...operation,
        parameters: mergeParameters(
          resolveParameters(pathItem.parameters),
          resolveParameters(operation.parameters)
        ),
        requestBody:
          operation.requestBody == null
            ? undefined
            : resolver.resolve<RequestBody>(operation.requestBody, `${where} request body`),
        responses:
          operation.responses == null
            ? undefined
            : Object.fromEntries(
                Object.entries(operation.responses).map(([status, response]) => [
                  status,
                  resolver.resolve<Response>(response, `${where} response ${status}`),
                ])
              ),
        method: method.toUpperCase(),
        path: routePath,
        slug:
          slugify(operation.operationId ?? "") || slugify(`${method}-${routePath}`) || "endpoint",
        tag: tagSlug(tag),
        tagName: tag,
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

function compareCodeUnits(left: string, right: string): number {
  if (left === right) return 0
  return left < right ? -1 : 1
}

function renderIndex(
  document: OpenApiDocument,
  operations: CollectedOperation[],
  { out, specFile }: { out: string; specFile: OpenApiSpecFile }
): string {
  const prefix = normalizeBasePath(out)
  const title = document.info?.title ?? "API Reference"
  const groups = new Map<string, CollectedOperation[]>()
  for (const operation of operations) {
    const group = groups.get(operation.tag)
    if (group == null) groups.set(operation.tag, [operation])
    else group.push(operation)
  }
  return escapeSpecHtml(
    `# ${escapeHeading(title)}\n\n${document.info?.description ?? ""}\n\n[Download the OpenAPI specification](/${specFile})\n\n${[...groups].map(([tag, items]) => `## ${escapeHeading(items[0]?.tagName ?? tag)}\n\n${items.map((item) => `- [${inlineCode(`${item.method} ${item.path}`)}](${absoluteSiteUrl(`${prefix}${tag}/${item.slug}`, "")})`).join("\n")}`).join("\n\n")}\n`
  )
}

function renderOperation(operation: CollectedOperation, resolver: RefResolver): string {
  // A parameter without a name is invalid and would render as an empty code span.
  const parametersList = operation.parameters.filter(
    (parameter): parameter is Parameter & { name: string } =>
      typeof parameter.name === "string" && parameter.name !== ""
  )
  const parameters =
    parametersList.length > 0
      ? `## Parameters\n\n${parametersList.map((parameter) => `- ${inlineCode(parameter.name)} (${oneLine(parameter.in ?? "")}${parameter.required ? ", required" : ""}): ${parameter.description ?? ""}`).join("\n")}\n`
      : ""
  const where = `${operation.method} ${operation.path}`
  const requestBody = renderRequestBody(operation.requestBody, resolver, where)
  const responses =
    operation.responses == null
      ? ""
      : `## Responses\n\n${Object.entries(operation.responses)
          .map(([status, response]) =>
            [
              `- ${inlineCode(status)}: ${response?.description ?? ""}`,
              ...renderMediaTypes(response?.content, resolver, {
                where: `${where} response ${status}`,
                indent: "  ",
              }),
            ].join("\n")
          )
          .join("\n")}\n`
  return escapeSpecHtml(
    `# ${escapeHeading(`${operation.method} ${operation.path}`)}\n\n${operation.summary ?? operation.description ?? ""}\n\n${parameters}\n${requestBody}${responses}`
  )
}

function renderRequestBody(
  requestBody: RequestBody | undefined,
  resolver: RefResolver,
  where: string
): string {
  if (requestBody == null) return ""
  const lead = [requestBody.required ? "Required." : "", requestBody.description ?? ""]
    .filter((part) => part !== "")
    .join(" ")
  const mediaTypes = renderMediaTypes(requestBody.content, resolver, {
    where: `${where} request body`,
  }).join("\n")
  const blocks = [lead, mediaTypes].filter((block) => block !== "")
  if (blocks.length === 0) return ""
  return `## Request Body\n\n${blocks.map((block) => `${block}\n\n`).join("")}`
}

function renderMediaTypes(
  content: OpenApiContent | undefined,
  resolver: RefResolver,
  { where, indent = "" }: { where: string; indent?: string }
): string[] {
  return Object.entries(content ?? {}).flatMap(([mediaType, media]) => {
    const schema = readContentSchema(media?.schema, resolver, `${where} ${mediaType} schema`)
    return [
      `${indent}- ${inlineCode(mediaType)}${schema.type == null ? "" : ` (${inlineCode(schema.type)})`}`,
      ...schema.properties.map(
        ({ name, type, required, description }) =>
          `${indent}  - ${inlineCode(name)} (${inlineCode(type)}, ${required ? "required" : "optional"})${description == null || description === "" ? "" : `: ${oneLine(description)}`}`
      ),
    ]
  })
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
