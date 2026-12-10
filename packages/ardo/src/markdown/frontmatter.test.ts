import { describe, expect, it } from "vitest"

import { findMarkdownFrontmatter, readMarkdownFrontmatter } from "./frontmatter"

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
