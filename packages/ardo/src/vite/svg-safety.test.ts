import { gzipSync } from "node:zlib"
import { describe, expect, it } from "vitest"

import { assertInertSvg, findActiveSvgContent } from "./svg-safety"

const svg = (body: string, attributes = "") =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg"${attributes}>${body}</svg>`)

describe("findActiveSvgContent", () => {
  it.each([
    ["plain shapes", svg('<rect width="4" height="3" fill="#0af"/>')],
    ["styles and links", svg('<style>.a{fill:red}</style><a href="#top"><path d="M0 0"/></a>')],
    ["a label with an equals sign", svg("<text>Step one = two</text>")],
    ["a label naming JavaScript", svg("<text>JavaScript: basics</text>")],
    ["an accessible label naming JavaScript", svg('<g aria-label="JavaScript: basics"/>')],
    ["a title naming script", svg("<title>The <![CDATA[<script>]]> element</title>")],
    ["a commented-out script", svg("<!-- <script>alert(1)</script> --><circle r='1'/>")],
    [
      "an XML declaration and doctype",
      Buffer.from(
        '<?xml version="1.0"?>\n<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "svg11.dtd">\n<svg/>'
      ),
    ],
    [
      "ordinary CSS with fonts, comments and gradients",
      svg(
        '<style>/* brand */ .a{font-family:"Inter",sans-serif;fill:url(#g)}</style><rect style="fill:url(\'#g\')"/>'
      ),
    ],
    ["a UTF-8 byte order mark", Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), svg("")])],
  ])("accepts %s", (_, source) => {
    expect(findActiveSvgContent(source)).toBeUndefined()
  })

  it.each([
    ["<script>", svg("<script>alert(1)</script>"), "<script> element"],
    ["a prefixed script", svg('<h:script xmlns:h="http://www.w3.org/1999/xhtml"/>'), "<script>"],
    [
      "a non-ASCII prefixed script",
      svg('<ü:script xmlns:ü="http://www.w3.org/2000/svg"/>'),
      "<script>",
    ],
    ["<SCRIPT/>", svg("<SCRIPT/>"), "<script> element"],
    ["foreignObject", svg("<foreignObject><div/></foreignObject>"), "<foreignObject>"],
    [
      "a non-ASCII prefixed foreignObject",
      svg('<ü:foreignObject xmlns:ü="http://www.w3.org/2000/svg"/>'),
      "<foreignObject>",
    ],
    ["onload", svg("", ' onload="alert(1)"'), "onload event handler"],
    ["onclick on a child", svg('<rect\nonclick = "alert(1)"/>'), "onclick event handler"],
    ["an unquoted handler", svg("<rect onclick=alert(1) />"), "onclick event handler"],
    [
      "a javascript: link",
      svg('<a href="javascript:alert(1)"><text>x</text></a>'),
      "a javascript: URL",
    ],
    ["an xlink javascript: link", svg("<a xlink:href='javascript:x'/>"), "a javascript: URL"],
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
    ["a style attribute URL", svg('<rect style="fill:url(javascript:x)"/>'), "a javascript: URL"],
    ["a <style> URL", svg("<style>a{cursor:url(javascript:x)}</style>"), "a javascript: URL"],
    [
      "a <style> CDATA URL",
      svg("<style><![CDATA[a{cursor:url('javascript:x')}]]></style>"),
      "a javascript: URL",
    ],
    [
      "a <style> URL split by a comment",
      svg("<style>a{cursor:url(java<!-- x -->script:x)}</style>"),
      "a javascript: URL",
    ],
    [
      "a <style> @import split across CDATA and text",
      svg('<style><![CDATA[@import "java]]>script:x";</style>'),
      "a javascript: URL",
    ],
    [
      "a <style> URL split by a nested element",
      svg("<style>a{cursor:url(java<x/>script:x)}</style>"),
      "a javascript: URL",
    ],
    [
      "a <style> URL with CSS escapes and comments",
      svg("<style>a{cursor:url(\\6a ava/**/scr\\ipt:x)}</style>"),
      "a javascript: URL",
    ],
    [
      "a style attribute URL with CSS escapes",
      svg('<rect style="fill:url(\\6A avascript:x)"/>'),
      "a javascript: URL",
    ],
    [
      "a quoted comment opener before a style URL",
      svg('<rect style=\'font-family:"/*";fill:url("javascript:x")\'/>'),
      "a javascript: URL",
    ],
    [
      "a quoted comment opener before a <style> URL",
      svg('<style>a{font-family:"/*";fill:url("javascript:x")}</style>'),
      "a javascript: URL",
    ],
    [
      "a backslash-newline inside a quoted <style> URL",
      svg('<style>a{fill:url("java\\\nscript:x")}</style>'),
      "a javascript: URL",
    ],
    [
      "a backslash-newline inside a quoted style attribute URL",
      svg("<rect style='fill:url(\"java\\\r\nscript:x\")'/>"),
      "a javascript: URL",
    ],
    ["a vbscript: URL in CSS", svg('<style>a{fill:url("VBScript:x")}</style>'), "vbscript: URL"],
    [
      "a data:text/html URL in CSS",
      svg("<rect style='fill:url(data: text/html,x)'/>"),
      "data:text/html URL",
    ],
    ["an @import", svg('<style>@import "https://example.test/a.css";</style>'), "imports"],
    ["an escaped @import", svg("<style>@\\69mport url(a.css);</style>"), "imports"],
    ["an entity declaration", Buffer.from('<!DOCTYPE svg [<!ENTITY x "y">]><svg/>'), "entities"],
    ["an XSLT stylesheet", Buffer.from('<?xml-stylesheet href="x.xsl"?><svg/>'), "stylesheet"],
    ["an unterminated attribute", svg('<a href="#top/>'), "malformed"],
    ["an unterminated comment", svg("<!-- <script>"), "malformed"],
    ["unreadable bytes", Buffer.from([0x89, 0x50, 0x4e, 0x47]), "cannot be checked"],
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
