import { gunzipSync } from "node:zlib"

/**
 * Why an SVG could run script when a reader opens its URL directly, or `undefined` when it is
 * inert. `.md` routes are the untrusted tier, so the SVG images they publish must stay inert.
 * The scan reads the whole file as text and errs on the side of rejecting: anything that looks
 * like script, an event handler, a `javascript:` URL or `<foreignObject>` fails, and so does
 * markup the scan cannot see through, such as entity declarations or an unknown encoding.
 */
export function findActiveSvgContent(source: Buffer): string | undefined {
  const text = decodeSvgText(source)
  if (text == null || !/<(?:[\w.-]+:)?svg[\s/>]/iu.test(text))
    return "it cannot be read as UTF-8 or UTF-16 SVG markup"
  if (/<!ENTITY/iu.test(text)) return "it declares XML entities, which can hide markup"
  if (/<\?xml-stylesheet/iu.test(text))
    return "it loads a stylesheet through a processing instruction"
  if (/<(?:[\w.-]+:)?script[\s/>]/iu.test(text)) return "it contains a <script> element"
  if (/<(?:[\w.-]+:)?foreignObject[\s/>]/iu.test(text))
    return "it contains a <foreignObject> element"
  const handler = /[\s"'/:](on[\w-]+)\s*=/iu.exec(text)
  if (handler != null) return `it has an ${handler[1]} event handler attribute`
  if (/javascript(?::|&colon;?)/iu.test(withoutObfuscation(text)))
    return "it contains a javascript: URL"
  return undefined
}

/** Throw when an SVG published for a `.md` route could run script. */
export function assertInertSvg(source: Buffer): void {
  const reason = findActiveSvgContent(source)
  if (reason != null)
    throw new Error(
      `SVG images in .md routes must not be able to run script, but ${reason}. Remove it, or reference the image from a trusted .mdx route.`
    )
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

/** Decode character references and drop the whitespace browsers ignore inside a URL scheme. */
function withoutObfuscation(text: string): string {
  return text
    .replaceAll(/&#x([\da-f]+);?/giu, (_, hex: string) => fromCodePoint(Number.parseInt(hex, 16)))
    .replaceAll(/&#(\d+);?/gu, (_, decimal: string) => fromCodePoint(Number.parseInt(decimal, 10)))
    .replaceAll(/[\s\p{Cc}]|&(?:tab|newline);?/giu, "")
}

function fromCodePoint(value: number): string {
  return value <= 0x10_ff_ff ? String.fromCodePoint(value) : ""
}
