import { gzipSync } from "node:zlib"
import { describe, expect, it } from "vitest"

import { assertInertSvg, findActiveSvgContent } from "./svg-safety"

const svg = (body: string, attributes = "") =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg"${attributes}>${body}</svg>`)

describe("findActiveSvgContent", () => {
  it.each([
    ["plain shapes", svg('<rect width="4" height="3" fill="#0af"/>')],
    ["styles and links", svg('<style>.a{fill:red}</style><a href="#top"><path d="M0 0"/></a>')],
    ["text that mentions script", svg("<text>See the scripts section</text>")],
    ["a UTF-8 byte order mark", Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), svg("")])],
  ])("accepts %s", (_, source) => {
    expect(findActiveSvgContent(source)).toBeUndefined()
  })

  it.each([
    ["<script>", svg("<script>alert(1)</script>"), "<script> element"],
    ["a prefixed script", svg('<h:script xmlns:h="http://www.w3.org/1999/xhtml"/>'), "<script>"],
    ["<SCRIPT/>", svg("<SCRIPT/>"), "<script> element"],
    ["foreignObject", svg("<foreignObject><div/></foreignObject>"), "<foreignObject>"],
    ["onload", svg("", ' onload="alert(1)"'), "onload event handler"],
    ["onclick on a child", svg('<rect\nonclick = "alert(1)"/>'), "onclick event handler"],
    [
      "a javascript: link",
      svg('<a href="javascript:alert(1)"><text>x</text></a>'),
      "a javascript: URL",
    ],
    [
      "an encoded javascript: link",
      svg('<a href="java&#x09;scr&#105;pt&#58;alert(1)"/>'),
      "a javascript: URL",
    ],
    [
      "an animated javascript: link",
      svg('<a><set attributeName="href" to="JavaScript:x"/></a>'),
      "a javascript: URL",
    ],
    ["an entity declaration", Buffer.from('<!DOCTYPE svg [<!ENTITY x "y">]><svg/>'), "entities"],
    ["an XSLT stylesheet", Buffer.from('<?xml-stylesheet href="x.xsl"?><svg/>'), "stylesheet"],
    ["unreadable bytes", Buffer.from([0x89, 0x50, 0x4e, 0x47]), "cannot be read"],
  ])("rejects %s", (_, source, reason) => {
    expect(findActiveSvgContent(source)).toContain(reason)
  })

  it("reads compressed and UTF-16 files before scanning them", () => {
    const active = svg("<script>alert(1)</script>")
    const text = active.toString("utf8")
    const utf16le = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(text, "utf16le")])
    const utf16be = Buffer.from(utf16le).swap16()
    for (const source of [gzipSync(active), utf16le, utf16be, Buffer.from(text, "utf16le")])
      expect(findActiveSvgContent(source)).toContain("<script> element")
  })

  it("names the trusted alternative in the build error", () => {
    expect(() => assertInertSvg(svg("<script/>"))).toThrow(/\.md routes .*trusted \.mdx route/u)
  })
})
