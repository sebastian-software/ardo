import type * as Ferromark from "ferromark"
import { prepareDocument } from "ferromark"
import { describe, expect, it, vi } from "vitest"

import { findMarkdownFrontmatter, readMarkdownFrontmatter } from "./frontmatter"

vi.mock("ferromark", async (importOriginal) => {
  const actual = await importOriginal<typeof Ferromark>()
  return { ...actual, prepareDocument: vi.fn(actual.prepareDocument) }
})

describe("findMarkdownFrontmatter", () => {
  it("finds a block after a byte order mark and points at the body as a string index", () => {
    const source = "\uFEFF---\ntitle: Über\n---\n# Body\n"
    const block = findMarkdownFrontmatter(source)
    expect(block).toStrictEqual({ bodyStart: 21, kind: "yaml", source: "title: Über\n" })
    expect(source.slice(block?.bodyStart)).toBe("# Body\n")
  })

  it("accepts CRLF line endings and spaces after the fences", () => {
    const source = "---  \r\ntitle: B\r\n---\t\r\nbody"
    const block = findMarkdownFrontmatter(source)
    expect(block?.source).toBe("title: B\r\n")
    expect(source.slice(block?.bodyStart)).toBe("body")
  })

  it("finds no block when the file does not start with a closed fence", () => {
    expect(findMarkdownFrontmatter("# Title\n")).toBeUndefined()
    expect(findMarkdownFrontmatter("\n---\ntitle: x\n---\n")).toBeUndefined()
    expect(findMarkdownFrontmatter("---\ntitle: x\n")).toBeUndefined()
  })

  it("finds the same block from the frontmatter lines as from the whole file", () => {
    const blocks = [
      "---\ntitle: x\n---\n",
      "﻿---\ntitle: ✓ é\n---\n",
      "---\r\ntitle: x\r\n---\r\n",
      "---\rtitle: x\r---\r",
      "--- \t\ntitle: x\n---  \n",
      "---\n---\n",
      "---\n\ntitle: x\n---\n",
      "---\ntitle: x\n...\nmore: y\n---\n",
      "---\ntitle: x\n+++\nmore: y\n---\n",
      "---\ntitle: x\n----\n ---\n--- x\nmore: y\n---\n",
      "+++\ntitle = 'x'\n+++\n",
      " ---\ntitle: x\n---\n",
      "--- yaml\ntitle: x\n---\n",
      "----\ntitle: x\n----\n",
      "---\ntitle: x\n",
      "\n---\ntitle: x\n---\n",
      "# Title\n---\ntitle: x\n---\n",
      "---\t\ntitle: x\n---\t",
      "---\ntitle: x\n---",
      "---\r\n---",
      "+++\ntitle = 'x'\n---\n+++\n",
      "\uFEFF\uFEFF---\ntitle: x\n---\n",
      "\t---\ntitle: x\n---\n",
      "---\n",
      "---",
      "- list item\n- title: x\n---\n",
    ]
    const sources = blocks.flatMap((block) => [
      block,
      `${block}# Body`,
      `${block}\n${long("Body ✓ text.")}\n---\nlater: z\n---\n`,
      `${block.replace("title", `${long("# comment ✓").trimEnd()}\ntitle`)}${long("Body.")}`,
      `${block.replace("title", "a".repeat(5000))}${long("Body.")}`,
    ])
    for (const source of sources) {
      expect(findMarkdownFrontmatter(source), JSON.stringify(source.slice(0, 40))).toStrictEqual(
        findInWholeFile(source)
      )
    }
  })
})

/** Repeat a line into a few thousand characters of page. */
function long(text: string): string {
  return `${text}\n`.repeat(Math.ceil(5000 / (text.length + 1)))
}

/** The block as Ferromark finds it when parsing the whole file. */
function findInWholeFile(source: string): ReturnType<typeof findMarkdownFrontmatter> {
  const { metadata } = prepareDocument(source, { format: "md", frontMatter: true })
  if (metadata.frontMatter == null || metadata.frontMatterSpan == null) return undefined
  const head = Buffer.from(source, "utf8").subarray(0, metadata.frontMatterSpan.end)
  return {
    bodyStart: head.toString("utf8").length,
    kind: metadata.frontMatterKind,
    source: metadata.frontMatter,
  }
}

describe("parsing cost", () => {
  it("parses nothing without an opening fence and only the block with one", () => {
    const parse = vi.mocked(prepareDocument)
    parse.mockClear()
    expect(findMarkdownFrontmatter("- list item\n".repeat(10_000))).toBeUndefined()
    expect(findMarkdownFrontmatter(`---\ntitle: x\n${long("Body.")}`)).toBeUndefined()
    expect(parse).not.toHaveBeenCalled()

    const block = findMarkdownFrontmatter(`---\ntitle: x\n---\n${long("Body.")}`)
    expect(block?.source).toBe("title: x\n")
    expect(parse.mock.calls.map(([source]) => source)).toStrictEqual(["---\ntitle: x\n---\n"])
  })
})

describe("readMarkdownFrontmatter", () => {
  it("parses YAML fields and returns no fields without a block", () => {
    expect(readMarkdownFrontmatter("---\ntitle: A\n---\n").data).toStrictEqual({ title: "A" })
    expect(readMarkdownFrontmatter("# A\n")).toStrictEqual({ bodyStart: 0, data: {} })
  })

  it("rejects what the build rejects", () => {
    expect(() => readMarkdownFrontmatter("+++\ntitle = 'x'\n+++\n")).toThrow(
      /use YAML frontmatter/u
    )
    expect(() => readMarkdownFrontmatter("---\n- a\n---\n")).toThrow(/mapping/u)
    expect(() => readMarkdownFrontmatter("---\ntitle: [x\n---\n")).toThrow(/end with a \]/u)
  })
})
