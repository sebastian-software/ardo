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
  let byteLineStarts: number[] | undefined
  let byteLength: number | undefined
  // Built on first use per non-ASCII line, so many links on one long line stay linear.
  const lineMaps = new Map<number, Uint32Array>()
  const lineEnd = (line: number) => lineStarts[line + 1] ?? text.length

  return {
    charOffset(byteOffset) {
      byteLineStarts ??= toByteOffsets(text, lineStarts)
      byteLength ??= Buffer.byteLength(text)
      const line = findLine(byteLineStarts, byteOffset)
      const lineBytes = (byteLineStarts[line + 1] ?? byteLength) - byteLineStarts[line]
      // Only an ASCII line has one byte per string unit.
      if (lineBytes === lineEnd(line) - lineStarts[line]) {
        return lineStarts[line] + Math.min(byteOffset - byteLineStarts[line], lineBytes)
      }
      let map = lineMaps.get(line)
      if (map == null) {
        map = byteToCharMap(text.slice(lineStarts[line], lineEnd(line)))
        lineMaps.set(line, map)
      }
      const within = Math.min(byteOffset - byteLineStarts[line], map.length - 1)
      return lineStarts[line] + map[within]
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

/**
 * String offset for every UTF-8 byte offset of one line. A lone surrogate takes the three bytes
 * of the replacement character that `Buffer.from` writes for it.
 */
function byteToCharMap(line: string): Uint32Array {
  const map = new Uint32Array(Buffer.byteLength(line) + 1)
  let byte = 0
  for (let char = 0; char < line.length;) {
    const code = line.codePointAt(char) ?? 0
    const size = code < 0x80 ? 1 : code < 0x8_00 ? 2 : code < 0x1_00_00 ? 3 : 4
    map.fill(char, byte, byte + size)
    byte += size
    char += code > 0xff_ff ? 2 : 1
  }
  map[byte] = line.length
  return map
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
