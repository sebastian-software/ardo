// Ardo's own declaration, which mdx-compile appends after the compiled body.
const ARDO_FRONTMATTER_DECLARATION = "const _ardoFrontmatter = "

// A page's own `frontmatter` export starts a line of the compiled module. Code samples and inline
// code that show such an export end up inside string literals, so they do not match.
const AUTHORED_FRONTMATTER_EXPORT = /^export\s+const\s+frontmatter\s*=\s*/mu

/**
 * A string value of a top-level key of a compiled route's frontmatter object: Ardo's
 * `_ardoFrontmatter` declaration, or the page's own `export const frontmatter` when the page
 * declares it. Nested values, such as `title` inside a feature list or a publication post's
 * `_ardoPost` author profiles, are never read, and text in the page body, such as JSX props or
 * `export const frontmatter` in a code block, is never taken for the frontmatter.
 */
export function extractFrontmatterValue(code: string, key: string): string | undefined {
  const objectStart = findFrontmatterObjectStart(code)
  return objectStart == null ? undefined : findTopLevelStringValue(code, objectStart, key)
}

function findFrontmatterObjectStart(code: string): number | undefined {
  const declarationStart = findArdoFrontmatterStart(code)
  if (declarationStart != null) {
    const valueStart = skipWhitespace(code, declarationStart + ARDO_FRONTMATTER_DECLARATION.length)
    if (code[valueStart] === "{") {
      return valueStart
    }
    // `const _ardoFrontmatter = frontmatter;` points at the page's own export.
    if (!/^frontmatter\b/u.test(code.slice(valueStart))) {
      return undefined
    }
  }

  const authoredExport = AUTHORED_FRONTMATTER_EXPORT.exec(code)
  if (authoredExport == null) {
    return undefined
  }
  const exportValueStart = authoredExport.index + authoredExport[0].length
  return code[exportValueStart] === "{" ? exportValueStart : undefined
}

/**
 * The start of Ardo's `_ardoFrontmatter` declaration. It follows all compiled
 * body output, and Ferromark rejects an authored binding of that name, so the
 * last occurrence at the start of a line is Ardo's. No later line starts with
 * the declaration: the generated values after it are either on a single line
 * or, once `transformWithOxc` prints them across several lines, indented, and
 * their JSON strings contain no raw newlines. Text such as a heading in
 * `_ardoToc` therefore never starts a line there.
 */
function findArdoFrontmatterStart(code: string): number | undefined {
  let index = code.lastIndexOf(ARDO_FRONTMATTER_DECLARATION)
  while (index > 0 && code[index - 1] !== "\n") {
    index = code.lastIndexOf(ARDO_FRONTMATTER_DECLARATION, index - 1)
  }
  return index === -1 ? undefined : index
}

/** Walk the object literal at `objectStart`, skipping strings and nested values. */
function findTopLevelStringValue(
  code: string,
  objectStart: number,
  key: string
): string | undefined {
  const keyPrefixes = [`"${key}":`, `${key}:`]
  let depth = 0
  let index = objectStart

  while (index < code.length) {
    const keyPrefix = depth === 1 ? findKeyPrefixAt(code, index, keyPrefixes) : undefined
    if (keyPrefix != null) {
      return readFrontmatterStringAtKey(code, index, keyPrefix)
    }

    depth += depthChange(code[index])
    if (depth === 0) {
      return undefined
    }
    index = isQuote(code[index]) ? findStringEnd(code, index) + 1 : index + 1
  }

  return undefined
}

function findKeyPrefixAt(code: string, index: number, keyPrefixes: string[]): string | undefined {
  const keyPrefix = keyPrefixes.find((prefix) => code.startsWith(prefix, index))
  return keyPrefix != null && hasFrontmatterKeyBoundary(code, index) ? keyPrefix : undefined
}

function depthChange(char: string | undefined): number {
  if (char === "{" || char === "[") {
    return 1
  }
  return char === "}" || char === "]" ? -1 : 0
}

function isQuote(char: string | undefined): boolean {
  return char === '"' || char === "'" || char === "`"
}

/** Index of the quote that closes the string starting at `quoteIndex`. */
function findStringEnd(code: string, quoteIndex: number): number {
  const quote = code[quoteIndex]
  let index = quoteIndex + 1
  while (index < code.length) {
    if (code[index] === "\\") {
      index += 2
      continue
    }
    if (code[index] === quote) {
      return index
    }
    index += 1
  }
  return code.length
}

/** The value of the key at `keyIndex`, when it is a double-quoted (JSON) string. */
function readFrontmatterStringAtKey(
  code: string,
  keyIndex: number,
  keyPrefix: string
): string | undefined {
  const valueIndex = skipWhitespace(code, keyIndex + keyPrefix.length)
  return code[valueIndex] === '"' ? parseQuotedFrontmatterString(code, valueIndex) : undefined
}

function hasFrontmatterKeyBoundary(code: string, keyIndex: number): boolean {
  if (keyIndex === 0) {
    return true
  }

  const previous = code[keyIndex - 1]
  return previous === "{" || previous === "," || isWhitespace(previous)
}

function isWhitespace(value: string | undefined): boolean {
  return value === " " || value === "\n" || value === "\r" || value === "\t"
}

function skipWhitespace(code: string, startIndex: number): number {
  let index = startIndex
  while (isWhitespace(code[index])) {
    index += 1
  }
  return index
}

function parseQuotedFrontmatterString(code: string, quoteIndex: number): string | undefined {
  let index = quoteIndex + 1
  let escaped = false

  while (index < code.length) {
    const char = code[index]
    if (char === '"' && !escaped) {
      return parseJsonString(code.slice(quoteIndex, index + 1))
    }

    escaped = char === "\\" && !escaped
    if (char !== "\\") {
      escaped = false
    }
    index += 1
  }

  return undefined
}

function parseJsonString(value: string): string | undefined {
  try {
    const parsedValue: unknown = JSON.parse(value)
    return typeof parsedValue === "string" ? parsedValue : undefined
  } catch {
    return undefined
  }
}
