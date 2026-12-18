import { describe, expect, it } from "vitest"

import { compileMdxRouteModule } from "../vite/mdx-compile"
import { locateContentError } from "./content-error"
import { prepareNativeMarkdown } from "./native-metadata"

const file = "/project/app/routes/deep.md"

describe("locateContentError", () => {
  it.each([
    ["md", `# Deep\n\n${"> ".repeat(101)}quote\n`],
    ["mdx", `# Deep\n\n${"> ".repeat(101)}quote\n`],
  ] as const)(
    "turns Ferromark's nesting limit in %s into a located content error",
    (format, source) => {
      const error = expect.objectContaining({
        message: expect.stringMatching(/^nesting too deep: maximum depth is \d+$/u),
        loc: expect.objectContaining({ file, line: 3 }),
        frame: expect.stringContaining("3 | > > >"),
      })
      expect(() => {
        prepareNativeMarkdown(source, format, { file })
        compileMdxRouteModule({ format, id: file, markdownConfig: undefined, source })
      }).toThrow(error)
    }
  )

  it("names any Ferromark span error and keeps the invalid MDX wording", () => {
    const source = "# Title\n\n<Tip>\n"
    const nested = locateContentError(
      file,
      source,
      new Error("nesting too deep at Span { start: 9, end: 9 }: maximum depth is 100")
    )
    const bare = locateContentError(
      file,
      source,
      new Error("unexpected token at Span { start: 9, end: 10 }")
    )
    const invalid = locateContentError(
      file,
      source,
      new Error("invalid MDX at Span { start: 9, end: 9 }: unexpected character")
    )

    expect(nested).toMatchObject({
      message: "nesting too deep: maximum depth is 100",
      loc: { line: 3, column: 0 },
    })
    expect(bare).toMatchObject({ message: "unexpected token", loc: { line: 3 } })
    expect(invalid).toMatchObject({ message: "unexpected character", loc: { line: 3 } })
  })
})
