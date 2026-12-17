import { describe, expect, it } from "vitest"

import { createSourcePositions } from "./source-positions"

/** The previous per-link computation: decode and split the whole prefix. */
function naive(text: string, byteOffset: number) {
  const prefix = Buffer.from(text).toString("utf8", 0, byteOffset)
  const lines = prefix.split("\n")
  return {
    charOffset: prefix.length,
    position: { line: lines.length, column: (lines.at(-1)?.length ?? 0) + 1 },
  }
}

const samples = [
  "",
  "[a](./b.md)",
  "# Title\n\nSee [the guide](./guide.md).\n",
  "Ümlaut — „Zitat“ [Link](./ä.md)\r\n\r\n- 🎉 [emoji](./e.md) and 日本語 [jp](./jp.md)\n",
  "\n\n\nend",
  "trailing newline\n",
  "lone \ud800 surrogate [x](./x.md)\nnext",
  "ascii line [a](./a.md)\nü line [b](./b.md)\nascii again [c](./c.md)",
]

describe("createSourcePositions", () => {
  it.each(samples)("matches decoding the prefix at every character boundary: %j", (text) => {
    const positions = createSourcePositions(text)
    const bytes = Buffer.from(text)
    for (let byteOffset = 0; byteOffset <= bytes.length; byteOffset++) {
      // Spans start at character boundaries, never inside a UTF-8 sequence.
      if (byteOffset < bytes.length && (bytes[byteOffset] & 0xc0) === 0x80) continue
      const expected = naive(text, byteOffset)
      const charOffset = positions.charOffset(byteOffset)
      expect(charOffset).toBe(expected.charOffset)
      expect(positions.position(charOffset)).toStrictEqual(expected.position)
    }
  })

  it.each([
    { layout: "one link per line", separator: "\n" },
    { layout: "every link on one line", separator: " " },
  ])("finds 10,000 link positions quickly with $layout", ({ separator }) => {
    const text = Array.from(
      { length: 10_000 },
      (_, index) => `- [Eintrag ${index} — ü](/guide/getting-started/) ✓`
    ).join(separator)
    const bytes = Buffer.from(text)
    const starts: number[] = []
    for (let index = bytes.indexOf("["); index !== -1; index = bytes.indexOf("[", index + 1)) {
      starts.push(index)
    }

    const startedAt = performance.now()
    const positions = createSourcePositions(text)
    const found = starts.map((start) => positions.position(positions.charOffset(start)))
    const elapsed = performance.now() - startedAt

    const lastStart = text.lastIndexOf("[")
    const lastLineStart = text.lastIndexOf("\n", lastStart) + 1
    expect(found.at(-1)).toStrictEqual({
      line: text.slice(0, lastStart).split("\n").length,
      column: lastStart - lastLineStart + 1,
    })
    expect(elapsed).toBeLessThan(1000)
  })
})
