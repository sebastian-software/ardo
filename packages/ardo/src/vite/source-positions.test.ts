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

  it("finds positions on a page with 10,000 links quickly", () => {
    const text = Array.from(
      { length: 10_000 },
      (_, index) => `- [Eintrag ${index} — ü](/guide/getting-started/) ✓\n`
    ).join("")
    const bytes = Buffer.from(text)
    const starts: number[] = []
    for (let index = bytes.indexOf("["); index !== -1; index = bytes.indexOf("[", index + 1)) {
      starts.push(index)
    }

    const startedAt = performance.now()
    const positions = createSourcePositions(text)
    const last = starts.map((start) => positions.position(positions.charOffset(start))).at(-1)

    expect(last).toStrictEqual({ line: 10_000, column: 3 })
    expect(performance.now() - startedAt).toBeLessThan(1000)
  })
})
