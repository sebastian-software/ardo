import { gunzipSync } from "node:zlib"
import { isPublicImageFile } from "./image-source"

/**
 * Why an SVG could run script when a reader opens its URL directly, or `undefined` when it is
 * inert. `.md` routes are the untrusted tier, so the SVG images they publish must stay inert.
 *
 * A small tokenizer walks the markup, so text such as `<text>JavaScript: basics</text>` passes.
 * It rejects `<script>` and `<foreignObject>` elements under any namespace prefix, `on…`
 * attributes, and `javascript:` URLs in attribute values or `<style>` content. It also rejects
 * what it cannot see through: entity declarations, stylesheet processing instructions,
 * malformed markup and unknown encodings.
 */
export function findActiveSvgContent(source: Buffer): string | undefined {
  const text = decodeSvgText(source)
  if (text == null) return "it cannot be read as UTF-8 or UTF-16 text"
  if (/<!ENTITY/iu.test(text)) return "it declares XML entities, which can hide markup"
  if (/<\?xml-stylesheet/iu.test(text))
    return "it loads a stylesheet through a processing instruction"
  return scanMarkup(text)
}

/**
 * Throw when an image that a `.md` page or post publishes is an SVG that could run script.
 * Files in `public/` are trusted like `.mdx`: they are served as-is whether or not a page uses them.
 */
export async function checkUntrustedSvg(
  image: { source: Buffer; format?: string; file: string },
  context: { untrusted?: boolean; publicDir?: string; root: string }
): Promise<void> {
  if (context.untrusted !== true) return
  if (image.format !== "svg" && !/\.svgz?$/iu.test(image.file)) return
  if (await isPublicImageFile(image.file, context)) return
  assertInertSvg(image.source)
}

/** Throw when an SVG published for a `.md` route could run script. */
export function assertInertSvg(source: Buffer): void {
  const reason = findActiveSvgContent(source)
  if (reason != null)
    throw new Error(
      `SVG images in .md routes must not be able to run script, but ${reason}. Remove it, or reference the image from a trusted .mdx route.`
    )
}

const MALFORMED = "its markup is malformed, so it cannot be checked"
const SCRIPT_URL = "it contains a javascript: URL"

/** `css` collects the text and CDATA of the open `<style>` element; comments are left out. */
type Scan = { text: string; index: number; open: string[]; hasSvgRoot: boolean; css: string }

function scanMarkup(text: string): string | undefined {
  const scan: Scan = { text, index: 0, open: [], hasSvgRoot: false, css: "" }
  while (scan.index < text.length) {
    const reason = scanStep(scan)
    if (reason != null) return reason
  }
  const css = findUnsafeCss(scan.css)
  if (css != null) return css
  return scan.hasSvgRoot ? undefined : "it has no <svg> element, so it cannot be checked"
}

/** Check the text up to the next `<` and the markup that starts there. */
function scanStep(scan: Scan): string | undefined {
  const { text } = scan
  const tag = text.indexOf("<", scan.index)
  const contentEnd = tag === -1 ? text.length : tag
  if (inStyle(scan)) scan.css += text.slice(scan.index, contentEnd)
  scan.index = contentEnd
  if (tag === -1) return undefined
  const special = specialEnd(text, tag)
  if (special === undefined) return scanElement(scan)
  if (special === -1) return MALFORMED
  if (inStyle(scan) && text.startsWith("<![CDATA[", tag))
    scan.css += text.slice(tag + 9, special - 3)
  scan.index = special
  return undefined
}

function inStyle(scan: Scan): boolean {
  return scan.open.includes("style")
}

/** The end of a comment, CDATA section, doctype or processing instruction; -1 if unterminated. */
function specialEnd(text: string, start: number): number | undefined {
  for (const [opener, closer] of [
    ["<!--", "-->"],
    ["<![CDATA[", "]]>"],
    ["<?", "?>"],
    ["<!", ">"],
  ] as const) {
    if (!text.startsWith(opener, start)) continue
    const end = text.indexOf(closer, start + opener.length)
    return end === -1 ? -1 : end + closer.length
  }
  return undefined
}

function scanElement(scan: Scan): string | undefined {
  const tag = readTag(scan.text, scan.index)
  if (typeof tag === "string") return tag
  scan.index = tag.end
  if (tag.closing) return closeElement(scan, tag.name)
  if (tag.name === "script") return "it contains a <script> element"
  if (tag.name === "foreignobject") return "it contains a <foreignObject> element"
  if (tag.name === "svg") scan.hasSvgRoot = true
  if (!tag.selfClosing) scan.open.push(tag.name)
  return undefined
}

type Tag = { name: string; closing: boolean; selfClosing: boolean; end: number }

/** Read one start or end tag. The name is its lower-case local name, without any prefix. */
function readTag(text: string, start: number): Tag | string {
  const closing = text[start + 1] === "/"
  const nameStart = start + (closing ? 2 : 1)
  const nameEnd = findFrom(text, nameStart, NAME_END)
  if (nameEnd === nameStart) return MALFORMED
  const name = localName(text.slice(nameStart, nameEnd))
  let index = nameEnd
  while (index < text.length) {
    index = findFrom(text, index, NON_SPACE)
    if (text[index] === ">") return { name, closing, selfClosing: false, end: index + 1 }
    if (text.startsWith("/>", index)) return { name, closing, selfClosing: true, end: index + 2 }
    const next = readAttribute(text, index)
    if (typeof next === "string") return next
    index = next
  }
  return MALFORMED
}

/** Check one attribute and return the index after it, or why the SVG is rejected. */
function readAttribute(text: string, start: number): number | string {
  if (text[start] === "/") return start + 1
  const nameEnd = findFrom(text, start, ATTRIBUTE_END)
  const name = localName(text.slice(start, nameEnd))
  if (name.startsWith("on")) return `it has an ${name} event handler attribute`
  const equals = findFrom(text, nameEnd, NON_SPACE)
  if (text[equals] !== "=") return equals
  const value = readValue(text, findFrom(text, equals + 1, NON_SPACE))
  if (value == null) return MALFORMED
  // Labels for assistive technology are text, not URLs; every other value may be one.
  if (name.startsWith("aria-")) return value.end
  if (name === "style") return findUnsafeCss(value.text) ?? value.end
  return hasScriptUrl(value.text) ? SCRIPT_URL : value.end
}

function readValue(text: string, start: number): { text: string; end: number } | undefined {
  const quote = text[start]
  if (quote !== '"' && quote !== "'") {
    const unquotedEnd = findFrom(text, start, VALUE_END)
    return { text: text.slice(start, unquotedEnd), end: unquotedEnd }
  }
  const closingQuote = text.indexOf(quote, start + 1)
  return closingQuote === -1
    ? undefined
    : { text: text.slice(start + 1, closingQuote), end: closingQuote + 1 }
}

function localName(qualified: string): string {
  return qualified.slice(qualified.lastIndexOf(":") + 1).toLowerCase()
}

const NAME_END = /[\s/>]/gu
const NON_SPACE = /\S/gu
const ATTRIBUTE_END = /[\s=/>]/gu
const VALUE_END = /[\s>]/gu

/** The index of the first match at or after `start`, or the text length; `pattern` is global. */
function findFrom(text: string, start: number, pattern: RegExp): number {
  pattern.lastIndex = start
  return pattern.exec(text)?.index ?? text.length
}

/** Close the innermost open element; the end of a `<style>` checks its combined CSS. */
function closeElement(scan: Scan, name: string): string | undefined {
  if (scan.open.at(-1) !== name) return undefined
  scan.open.pop()
  if (inStyle(scan) || scan.css === "") return undefined
  const css = scan.css
  scan.css = ""
  return findUnsafeCss(css)
}

/**
 * Why CSS from a `<style>` element or `style` attribute is rejected. Nothing is dropped before
 * the check, so no comment or string rule can hide a declaration: escapes are decoded, and the
 * whitespace, quotes and comment markers that could split a word are deleted, never the text
 * between them. This errs on the side of rejecting.
 */
function findUnsafeCss(css: string): string | undefined {
  const normalized = decodeReferences(css)
    .replaceAll(/\\(?:\r\n|[\n\r\f])/gu, "")
    .replaceAll(/\\([\da-f]{1,6})(?:\r\n|[ \t\n\r\f])?/giu, (_, hex: string) =>
      fromCodePoint(Number.parseInt(hex, 16))
    )
    .replaceAll(/\\(.)/gsu, "$1")
    .replaceAll(/[\s\p{Cc}"'`]|\/\*|\*\//gu, "")
    .toLowerCase()
  const url = /javascript:|vbscript:|data:text\/html/u.exec(normalized)
  if (url != null) return `it contains a ${url[0]} URL`
  return normalized.includes("@import") ? "its CSS imports another stylesheet" : undefined
}

/** Whether a value names a `javascript:` URL once references and ignored whitespace are gone. */
function hasScriptUrl(value: string): boolean {
  const plain = decodeReferences(value).replaceAll(/[\s\p{Cc}]|&(?:tab|newline);?/giu, "")
  return /javascript(?::|&colon;?)/iu.test(plain)
}

function decodeReferences(value: string): string {
  return value
    .replaceAll(/&#x([\da-f]+);?/giu, (_, hex: string) => fromCodePoint(Number.parseInt(hex, 16)))
    .replaceAll(/&#(\d+);?/gu, (_, decimal: string) => fromCodePoint(Number.parseInt(decimal, 10)))
}

function fromCodePoint(value: number): string {
  return value <= 0x10_ff_ff ? String.fromCodePoint(value) : ""
}

function decodeSvgText(source: Buffer): string | undefined {
  let bytes = source
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    try {
      bytes = gunzipSync(bytes)
    } catch {
      return undefined
    }
  }
  // XML names its encoding with a byte order mark or, for UTF-16, with zero bytes around `<?`.
  if ((bytes[0] === 0xfe && bytes[1] === 0xff) || (bytes[0] === 0 && bytes[1] !== 0))
    return new TextDecoder("utf-16le").decode(
      Buffer.from(bytes.subarray(0, bytes.length - (bytes.length % 2))).swap16()
    )
  if ((bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] !== 0 && bytes[1] === 0))
    return new TextDecoder("utf-16le").decode(bytes)
  return new TextDecoder("utf-8").decode(bytes)
}
