/** One-based line and column, with the column counted in UTF-16 code units. */
export type SourcePosition = { line: number; column: number }

/**
 * Line and column lookups for one text, built once so each lookup costs a binary search and
 * at most one line of work instead of a scan from the start of the text.
 */
export type SourcePositions = {
  /** String offset of a UTF-8 byte offset into the text's encoding. */
  charOffset: (byteOffset: number) => number
  /** Line and column of a string offset. */
  position: (charOffset: number) => SourcePosition
}

export function createSourcePositions(text: string): SourcePositions {
  const lineStarts = [0]
  for (let index = text.indexOf("\n"); index !== -1; index = text.indexOf("\n", index + 1)) {
    lineStarts.push(index + 1)
  }
  let bytes: Buffer | undefined
  let byteLineStarts: number[] | undefined

  return {
    charOffset(byteOffset) {
      bytes ??= Buffer.from(text)
      byteLineStarts ??= toByteOffsets(text, lineStarts)
      const line = findLine(byteLineStarts, byteOffset)
      return lineStarts[line] + bytes.toString("utf8", byteLineStarts[line], byteOffset).length
    },
    position(charOffset) {
      const line = findLine(lineStarts, charOffset)
      return { line: line + 1, column: charOffset - lineStarts[line] + 1 }
    },
  }
}

function toByteOffsets(text: string, lineStarts: number[]): number[] {
  const byteStarts = [0]
  for (let line = 1; line < lineStarts.length; line++) {
    const length = Buffer.byteLength(text.slice(lineStarts[line - 1], lineStarts[line]))
    byteStarts.push(byteStarts[line - 1] + length)
  }
  return byteStarts
}

/** Index of the last line that starts at or before the offset. */
function findLine(starts: number[], offset: number): number {
  let low = 0
  let high = starts.length - 1
  while (low < high) {
    const middle = (low + high + 1) >>> 1
    if (starts[middle] <= offset) low = middle
    else high = middle - 1
  }
  return low
}
