/**
 * Strips leading and trailing blank lines and removes the indentation that all
 * non-blank lines share, so template literals in indented JSX render cleanly.
 *
 * The build-time code block prepass and the runtime `ArdoCodeBlock` both use
 * this function, so a block gets the same text and line numbers either way.
 * Lines that contain only spaces or tabs count as blank. Trailing whitespace
 * on content lines is kept.
 */
export function outdent(text: string): string {
  const trimmedLines = trimBlankLines(text.split("\n"))
  if (trimmedLines.length === 0) {
    return ""
  }

  const commonIndent = getCommonIndent(trimmedLines)
  if (commonIndent === 0) {
    return trimmedLines.join("\n")
  }

  return trimmedLines.map((line) => stripIndent(line, commonIndent)).join("\n")
}

function trimBlankLines(lines: string[]): string[] {
  let start = 0
  let end = lines.length

  while (start < end && lines[start].trim().length === 0) {
    start++
  }

  while (end > start && lines[end - 1].trim().length === 0) {
    end--
  }

  return lines.slice(start, end)
}

function getCommonIndent(lines: string[]): number {
  let minIndent = Number.POSITIVE_INFINITY

  for (const line of lines) {
    if (line.trim().length === 0) {
      continue
    }

    minIndent = Math.min(minIndent, getLeadingWhitespaceLength(line))
  }

  return Number.isFinite(minIndent) ? minIndent : 0
}

function stripIndent(line: string, commonIndent: number): string {
  return line.slice(Math.min(commonIndent, getLeadingWhitespaceLength(line)))
}

function getLeadingWhitespaceLength(line: string): number {
  let index = 0
  while (index < line.length && (line[index] === " " || line[index] === "\t")) {
    index++
  }
  return index
}
