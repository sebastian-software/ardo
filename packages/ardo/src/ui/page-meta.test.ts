import { describe, expect, it } from "vitest"

import type { PageData, PageFrontmatter } from "../config/types"

import { resolveArdoLabels } from "./labels"
import { resolveEditLink, resolveLastUpdated } from "./page-meta"

const labels = resolveArdoLabels(undefined)

function page(frontmatter: PageFrontmatter = {}, lastUpdated?: number): PageData {
  return {
    content: "",
    filePath: "/project/app/content/guide/setup guide.mdx",
    frontmatter,
    lastUpdated,
    relativePath: "guide/setup guide.mdx",
    title: "Setup",
    toc: [],
  }
}

describe("resolveEditLink", () => {
  const siteConfig = { editLink: { pattern: "https://example.com/edit/:path" } }

  it("fills the pattern with the encoded source path", () => {
    expect(resolveEditLink({ pageData: page(), siteConfig, labels })).toStrictEqual({
      href: "https://example.com/edit/guide/setup%20guide.mdx",
      show: true,
      text: labels.page.edit,
    })
  })

  it("prefers the component option and hides the link for editLink: false", () => {
    const editLink = { pattern: "https://other.example/:path", text: "Fix" }
    expect(resolveEditLink({ pageData: page(), siteConfig, labels, editLink }).text).toBe("Fix")
    expect(resolveEditLink({ pageData: page({ editLink: false }), siteConfig, labels }).show).toBe(
      false
    )
  })
})

describe("resolveLastUpdated", () => {
  const siteConfig = { lastUpdated: { enabled: true } }
  const date = Date.UTC(2026, 0, 15)

  it("formats the date in UTC for the locale", () => {
    expect(
      resolveLastUpdated({ pageData: page({}, date), siteConfig, labels, locale: "de" })
    ).toStrictEqual({ label: labels.page.lastUpdated, show: true, text: "15. Januar 2026" })
  })

  it("hides the date when disabled, missing, or turned off by the page", () => {
    expect(resolveLastUpdated({ pageData: page({}, date), siteConfig: {}, labels }).show).toBe(
      false
    )
    expect(resolveLastUpdated({ pageData: page(), siteConfig, labels }).show).toBe(false)
    expect(
      resolveLastUpdated({ pageData: page({ lastUpdated: false }, date), siteConfig, labels }).show
    ).toBe(false)
  })
})
