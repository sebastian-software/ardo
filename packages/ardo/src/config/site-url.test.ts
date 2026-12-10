import { describe, expect, it } from "vitest"

import { absoluteSiteUrl, isSiteOrigin } from "./site-url"

describe("absoluteSiteUrl", () => {
  it.each(["https://example.com", "https://example.com/"])(
    "joins a public path onto the origin %s once",
    (siteUrl) => {
      expect(absoluteSiteUrl("/docs/guide", siteUrl)).toBe("https://example.com/docs/guide")
      expect(absoluteSiteUrl("/", siteUrl)).toBe("https://example.com/")
    }
  )

  it("percent-encodes spaces and non-ASCII characters but keeps existing escapes", () => {
    expect(absoluteSiteUrl("/guide/my page/über", "https://example.com")).toBe(
      "https://example.com/guide/my%20page/%C3%BCber"
    )
    expect(absoluteSiteUrl("/guide/my%20page", "https://example.com")).toBe(
      "https://example.com/guide/my%20page"
    )
  })

  it("returns the encoded path without a site URL", () => {
    expect(absoluteSiteUrl("/guide/my page", "")).toBe("/guide/my%20page")
  })
})

describe("isSiteOrigin", () => {
  it.each(["https://example.com", "https://example.com/", "http://localhost:4173"])(
    "accepts %s",
    (value) => {
      expect(isSiteOrigin(value)).toBe(true)
    }
  )

  it.each([
    "https://user.github.io/repo",
    "https://example.com/docs/",
    "https://x/?a",
    "https://x/#a",
    "https://x/?",
  ])("rejects %s", (value) => {
    expect(isSiteOrigin(value)).toBe(false)
  })
})
