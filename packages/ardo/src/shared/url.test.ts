import { describe, expect, it } from "vitest"

import { toAbsoluteUrl } from "./route-identity"
import {
  isAbsoluteUrl,
  isExternalUrl,
  isMarkdownFile,
  joinUrlPath,
  normalizeBasePath,
  trimSlashes,
} from "./url"

describe("trimSlashes", () => {
  it("removes every leading and trailing slash", () => {
    expect(trimSlashes("//docs/guide//")).toBe("docs/guide")
    expect(trimSlashes("/")).toBe("")
    expect(trimSlashes("docs")).toBe("docs")
  })
})

describe("normalizeBasePath", () => {
  it("spells a base path with one slash on each side", () => {
    expect(normalizeBasePath(" docs ")).toBe("/docs/")
    expect(normalizeBasePath("//docs/v6//")).toBe("/docs/v6/")
    expect(normalizeBasePath("")).toBe("/")
    expect(normalizeBasePath("//")).toBe("/")
  })
})

describe("joinUrlPath", () => {
  it("joins directory paths with a trailing slash", () => {
    expect(joinUrlPath("/docs/", "v6")).toBe("/docs/v6/")
    expect(joinUrlPath("docs", "/v6/")).toBe("/docs/v6/")
    expect(joinUrlPath("/", "/v6")).toBe("/v6/")
    expect(joinUrlPath("/docs/", "/")).toBe("/docs/")
    expect(joinUrlPath("/", "/")).toBe("/")
  })
})

describe("toAbsoluteUrl", () => {
  it("puts a route or file path under the deployment base on the site origin", () => {
    const config = { deploymentBase: "/docs/", siteUrl: "https://example.com" }
    expect(toAbsoluteUrl("/sitemap.xml", config)).toBe("https://example.com/docs/sitemap.xml")
    expect(toAbsoluteUrl("/guide/", config)).toBe("https://example.com/docs/guide")
    expect(toAbsoluteUrl("/", config)).toBe("https://example.com/docs/")
    expect(toAbsoluteUrl("/my page", config)).toBe("https://example.com/docs/my%20page")
  })

  it("returns the public path without a siteUrl", () => {
    expect(toAbsoluteUrl("/llms-full.txt", { deploymentBase: "/", siteUrl: "" })).toBe(
      "/llms-full.txt"
    )
  })
})

describe("isMarkdownFile", () => {
  it("accepts .md and .mdx files only", () => {
    expect(isMarkdownFile("guide/intro.md")).toBe(true)
    expect(isMarkdownFile("intro.mdx")).toBe(true)
    expect(isMarkdownFile("intro.markdown")).toBe(false)
    expect(isMarkdownFile("intro.tsx")).toBe(false)
  })
})

describe("isExternalUrl", () => {
  it("treats http(s) and protocol-relative URLs as external", () => {
    expect(isExternalUrl("https://example.com")).toBe(true)
    expect(isExternalUrl("HTTP://example.com")).toBe(true)
    expect(isExternalUrl("//cdn.example.com/a.js")).toBe(true)
  })

  it("treats paths, anchors, and other schemes as internal links", () => {
    expect(isExternalUrl("/guide/")).toBe(false)
    expect(isExternalUrl("guide/intro")).toBe(false)
    expect(isExternalUrl("#setup")).toBe(false)
    expect(isExternalUrl("mailto:team@example.com")).toBe(false)
    expect(isExternalUrl("https:/example.com")).toBe(false)
  })
})

describe("isAbsoluteUrl", () => {
  it("accepts any scheme and protocol-relative URLs, but not paths", () => {
    expect(isAbsoluteUrl("https://example.com")).toBe(true)
    expect(isAbsoluteUrl("mailto:team@example.com")).toBe(true)
    expect(isAbsoluteUrl("//cdn.example.com")).toBe(true)
    expect(isAbsoluteUrl("/guide/")).toBe(false)
    expect(isAbsoluteUrl("./intro")).toBe(false)
    expect(isAbsoluteUrl("?tab=1")).toBe(false)
  })
})
