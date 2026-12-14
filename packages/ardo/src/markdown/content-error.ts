import { YAMLParseError } from "yaml"

type SourceDiagnostic = {
  file: string
  source: string
  offset: number
  message: string
  cause?: unknown
}

/** An authored content error, with the original position Vite uses for its overlay. */
export class ContentError extends Error {
  readonly frame: string
  readonly loc: { file: string; line: number; column: number }

  constructor({ file, source, offset, message, cause }: SourceDiagnostic) {
    super(message, { cause })
    const before = source.slice(0, offset).split("\n")
    const line = before.length
    const column = before.at(-1)?.length ?? 0
    this.loc = { file, line, column }
    this.frame = codeFrame(source, line, column)
  }
}

export function contentErrorAtByte({ offset, ...diagnostic }: SourceDiagnostic): ContentError {
  const index = Buffer.from(diagnostic.source).subarray(0, offset).toString("utf8").length
  return new ContentError({ ...diagnostic, offset: index })
}

/** Convert Ferromark and YAML parser errors, leaving other errors available to their caller. */
export function locateContentError(file: string, source: string, error: unknown): unknown {
  if (error instanceof YAMLParseError) {
    const frontmatterStart = source.indexOf("\n") + 1
    return new ContentError({
      file,
      source,
      offset: frontmatterStart + error.pos[0],
      message: `Invalid YAML frontmatter: ${error.message}`,
      cause: error,
    })
  }
  if (!(error instanceof Error)) return error
  const span = /^invalid MDX at Span \{ start: (\d+), end: \d+ \}: (.*)$/su.exec(error.message)
  if (span == null) {
    if (
      /^\[ardo\] (?:\w+ frontmatter is not supported|YAML frontmatter must|YAML frontmatter field names)/u.test(
        error.message
      )
    ) {
      return new ContentError({
        file,
        source,
        offset: 0,
        message: error.message.replace(/^\[ardo\] /u, ""),
        cause: error,
      })
    }
    return error
  }
  const message = span[2]
  if (message.startsWith("unclosed JSX element")) {
    const unclosed = findUnclosedTag(source)
    if (unclosed != null) {
      return new ContentError({
        file,
        source,
        offset: unclosed.index,
        message: `unclosed <${unclosed.name}>`,
        cause: error,
      })
    }
  }
  return contentErrorAtByte({ file, source, offset: Number(span[1]), message, cause: error })
}

/** Ferromark locates an unclosed tag at EOF. Find its opening tag for the diagnostic. */
function findUnclosedTag(source: string): { index: number; name: string } | undefined {
  const tags =
    /(?:^ {0,3}(?:`{3,}|~{3,})[^\n]*\n[\s\S]*?^ {0,3}(?:`{3,}|~{3,})[^\n]*$)|(?:`+[^`\n]*`+)|(?<!\\)<(\/?)([\w][\w.:-]*)(?:\s+(?:"[^"]*"|'[^']*'|[^>"'])*)?\s*(\/?)>/gmu
  const open: Array<{ index: number; name: string }> = []
  for (const tag of source.matchAll(tags)) {
    const [, closing, name, selfClosing] = tag
    if (name == null) continue
    if (closing === "/") {
      if (open.at(-1)?.name === name) open.pop()
    } else if (selfClosing !== "/" && !tag[0].endsWith("/>")) {
      open.push({ index: tag.index, name })
    }
  }
  return open.at(-1)
}

function codeFrame(source: string, line: number, column: number): string {
  const lines = source.split(/\r?\n/u)
  const first = Math.max(1, line - 1)
  const last = Math.min(lines.length, line + 1)
  const width = String(last).length
  return lines
    .slice(first - 1, last)
    .flatMap((text, index) => {
      const number = first + index
      const entry = `${String(number).padStart(width)} | ${text}`
      if (number !== line) return [entry]
      const indentation = text.slice(0, column).replaceAll(/[^\t]/gu, " ")
      return [entry, `${" ".repeat(width)} | ${indentation}^`]
    })
    .join("\n")
}

/** Error prototypes do not cross copies of Ardo loaded by Vite or bundled in the SSR output. */
export function isContentError(error: unknown): error is ContentError {
  if (!(error instanceof Error)) return false
  const { loc, frame } = error as Error & { loc?: Partial<ContentError["loc"]>; frame?: string }
  return (
    typeof frame === "string" &&
    typeof loc?.file === "string" &&
    typeof loc.line === "number" &&
    typeof loc.column === "number"
  )
}
