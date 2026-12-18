import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import type { Plugin } from "vite"
import { afterEach, describe, expect, it, vi } from "vitest"

import { isContentError } from "../markdown/content-error"
import { createMdxPlugin } from "./mdx-plugin"
import {
  locateRouteDiagnostic,
  originalPosition,
  readBuilderRouteSourceMaps,
  readRouteSourceMaps,
} from "./route-diagnostic"

const source = `---
title: Broken
---

# Broken

Some text.

More text.

Even more.

import { Thing } from '../Missing'

<Thing />
`

let directory: string | undefined
afterEach(() => {
  if (directory != null) rmSync(directory, { recursive: true, force: true })
  directory = undefined
})

function writeRoute(): string {
  directory = mkdtempSync(path.join(tmpdir(), "ardo-route-diagnostic-"))
  const file = path.join(directory, "broken.mdx")
  writeFileSync(file, source)
  return file
}

async function compile(plugin: Plugin, file: string): Promise<string> {
  const transform = plugin.transform
  const handler = typeof transform === "function" ? transform : transform?.handler
  if (handler == null) throw new Error("The Markdown plugin has no transform hook.")
  const context = { environment: { name: "client" }, addWatchFile: vi.fn() }
  const result: unknown = await Reflect.apply(handler, context, [source, file, {}])
  if (typeof result !== "object" || result === null || !("code" in result)) {
    throw new Error("The Markdown plugin did not compile the route.")
  }
  return String(result.code)
}

/** Rolldown's UNRESOLVED_IMPORT diagnostic, which locates the compiled module. */
function unresolvedImport(file: string, code: string) {
  const lines = code.split("\n")
  const line = lines.findIndex((text) => text.includes('"../Missing"'))
  const error = Object.assign(
    new Error(
      "\u001B[31m[UNRESOLVED_IMPORT] \u001B[0mCould not resolve '../Missing' in app/routes/broken.mdx\n   ╭─[ app/routes/broken.mdx:2:23 ]"
    ),
    {
      code: "UNRESOLVED_IMPORT",
      exporter: "../Missing",
      id: file,
      loc: { file, line: line + 1, column: lines[line]?.indexOf('"../Missing"') ?? 0 },
    }
  )
  return error
}

describe("locateRouteDiagnostic", () => {
  it("maps a Rolldown diagnostic in a compiled MDX route back to the authored line", async () => {
    const file = writeRoute()
    const plugin = createMdxPlugin(undefined)
    const code = await compile(plugin, file)
    const error = unresolvedImport(file, code)
    expect(error.loc.line).not.toBe(13)
    // Without the specifier, only the source map can place the diagnostic.
    Reflect.deleteProperty(error, "exporter")

    const located = locateRouteDiagnostic(error, { sourceMap: readRouteSourceMaps([plugin]) })

    expect(isContentError(located)).toBe(true)
    expect(located).toMatchObject({
      loc: { file, line: 13, column: 22 },
      message: "Could not resolve '../Missing'",
      frame: expect.stringContaining("13 | import { Thing } from '../Missing'"),
      cause: error,
    })
    expect(located).not.toMatchObject({ frame: expect.stringContaining('"../Missing"') })
  })

  it("reads source maps from each environment when environments do not share a config", async () => {
    const file = writeRoute()
    const plugin = createMdxPlugin(undefined)
    const code = await compile(plugin, file)
    const error = unresolvedImport(file, code)
    Reflect.deleteProperty(error, "exporter")
    const sourceMap = readBuilderRouteSourceMaps({
      config: { plugins: [createMdxPlugin(undefined)] },
      environments: { client: { config: { plugins: [plugin] } } },
    })

    expect(locateRouteDiagnostic(error, { sourceMap })).toMatchObject({ loc: { line: 13 } })
  })

  it("finds an unresolved import in the source without a source map", async () => {
    const file = writeRoute()
    const code = await compile(createMdxPlugin(undefined), file)

    const located = locateRouteDiagnostic(unresolvedImport(file, code))

    expect(located).toMatchObject({ loc: { line: 13 } })
  })

  it("reframes a dev server error that Vite already mapped to the source", () => {
    const file = writeRoute()
    const error = Object.assign(new Error('Failed to resolve import "../Missing"'), {
      loc: { file, line: 13, column: 22 },
      frame: '2 | import { Thing } from "../Missing";',
    })

    const located = locateRouteDiagnostic(error, { mapped: true })

    expect(located).toMatchObject({
      frame: expect.stringContaining("13 | import { Thing } from '../Missing'"),
    })
  })

  it("locates a page that fails to load in the dev module runner", () => {
    const file = writeRoute()
    const error = new Error(
      `Failed to load url ../Missing (resolved id: ../Missing) in ${file}. Does the file exist?`
    )

    const located = locateRouteDiagnostic(error, { mapped: true })

    expect(located).toMatchObject({ loc: { file, line: 13, column: 22 } })
  })

  it("locates a dev load failure in a project path with spaces", () => {
    directory = mkdtempSync(path.join(tmpdir(), "ardo route diagnostic "))
    const file = path.join(directory, "dev site", "index.mdx")
    mkdirSync(path.dirname(file))
    writeFileSync(file, source)
    const error = new Error(
      `Failed to load url ../Missing (resolved id: ../Missing) in ${file}. Does the file exist?`
    )

    expect(locateRouteDiagnostic(error, { mapped: true })).toMatchObject({
      loc: { file, line: 13, column: 22 },
    })
  })

  it("finds a multiline import and skips the same import in an earlier code example", () => {
    directory = mkdtempSync(path.join(tmpdir(), "ardo-route-diagnostic-"))
    const file = path.join(directory, "multiline.mdx")
    writeFileSync(
      file,
      [
        "# Example",
        "",
        "```mdx",
        "import { Thing } from '../Missing'",
        "```",
        "",
        "import {",
        "  Thing,",
        "  Other,",
        "} from '../Missing'",
        "",
        "<Thing />",
        "",
      ].join("\n")
    )
    const error = new Error(
      `Failed to load url ../Missing (resolved id: ../Missing) in ${file}. Does the file exist?`
    )

    expect(locateRouteDiagnostic(error, { mapped: true })).toMatchObject({
      loc: { file, line: 10, column: 7 },
      frame: expect.stringContaining("10 | } from '../Missing'"),
    })
  })

  it.each([
    [
      "a string in an exported array",
      [
        "export const paths = [",
        "  './one',",
        "  '../Missing',",
        "]",
        "",
        "import { Thing } from '../Missing'",
      ],
      6,
    ],
    [
      "a fenced example opened on a list item",
      [
        "- Example:",
        "  ```mdx",
        "import { Thing } from '../Missing'",
        "  ```",
        "",
        "import { Thing } from '../Missing'",
      ],
      6,
    ],
    [
      "a fence opened after a list marker",
      [
        "1. ```mdx",
        "import { Thing } from '../Missing'",
        "```",
        "",
        "import { Thing } from '../Missing'",
      ],
      5,
    ],
    [
      "an indented import in a list item",
      [
        "- Example:",
        "",
        "  import { Thing } from '../Missing'",
        "",
        "import { Thing } from '../Missing'",
      ],
      5,
    ],
    [
      "an exported string before a side-effect import",
      ["export const note = '../Missing'", "", "import '../Missing'"],
      3,
    ],
  ])("skips %s and finds the import that MDX runs", (_name, lines, line) => {
    directory = mkdtempSync(path.join(tmpdir(), "ardo-route-diagnostic-"))
    const file = path.join(directory, "route.mdx")
    writeFileSync(file, [...lines, "", "<Thing />", ""].join("\n"))
    const error = new Error(
      `Failed to load url ../Missing (resolved id: ../Missing) in ${file}. Does the file exist?`
    )

    expect(locateRouteDiagnostic(error, { mapped: true })).toMatchObject({ loc: { file, line } })
  })

  it("leaves errors outside Markdown routes unchanged", () => {
    const error = Object.assign(new Error("broken"), {
      loc: { file: "/project/app/Widget.tsx", line: 1, column: 0 },
    })
    expect(locateRouteDiagnostic(error)).toBe(error)
    expect(locateRouteDiagnostic("broken")).toBe("broken")
  })
})

describe("originalPosition", () => {
  it("decodes version 3 mappings, including negative deltas", () => {
    // Line 0: column 0 -> source 0:0; line 1: column 4 -> source 2:2, column 10 -> source 1:0.
    const mappings = "AAAA;IAEE,MADF"
    expect(originalPosition(mappings, 0, 3)).toStrictEqual({ line: 0, column: 3 })
    expect(originalPosition(mappings, 1, 6)).toStrictEqual({ line: 2, column: 4 })
    expect(originalPosition(mappings, 1, 12)).toStrictEqual({ line: 1, column: 2 })
    expect(originalPosition(mappings, 1, 2)).toBeUndefined()
  })
})
