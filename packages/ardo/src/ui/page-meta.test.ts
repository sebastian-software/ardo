import { describe, expect, it, vi } from "vitest"

import type { PageData, PageFrontmatter } from "../config/types"
import type { ArdoEditLinkPage } from "../runtime/hooks"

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

  it("passes the original project-relative file, logical path, locale, and frontmatter to a callback", () => {
    const pageData = {
      ...page({ branch: "release-6" }),
      sourcePath: "app/content/guide/setup guide.mdx",
    }
    const pattern = vi.fn(
      ({ relativePath, frontmatter }: ArdoEditLinkPage) =>
        `https://example.com/${String(frontmatter.branch)}/${relativePath
          .split("/")
          .map((part) => encodeURIComponent(part))
          .join("/")}`
    )
    const input = { pageData, siteConfig, labels, path: "/de/guide/setup", locale: "de" }
    expect(resolveEditLink({ ...input, editLink: { pattern } }).href).toBe(
      "https://example.com/release-6/app/content/guide/setup%20guide.mdx"
    )
    expect(pattern).toHaveBeenCalledWith({
      relativePath: "app/content/guide/setup guide.mdx",
      path: "/de/guide/setup",
      locale: "de",
      frontmatter: { branch: "release-6" },
    })
    expect(resolveEditLink(input).href).toBe("https://example.com/edit/guide/setup%20guide.mdx")
  })

  it("hides the link when the callback returns undefined or frontmatter opts out", () => {
    const pattern = vi.fn<() => string | undefined>()
    const input = { labels, siteConfig: { editLink: { pattern } } }
    expect(resolveEditLink({ ...input, pageData: page() }).show).toBe(false)
    expect(pattern).toHaveBeenCalledTimes(1)
    expect(resolveEditLink({ ...input, pageData: page({ editLink: false }) }).show).toBe(false)
    expect(pattern).toHaveBeenCalledTimes(1)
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

  it("enables an options object unless explicitly disabled", () => {
    const input = { pageData: page({}, date), labels, siteConfig: {} }
    expect(resolveLastUpdated({ ...input, lastUpdated: { text: "Updated" } })).toMatchObject({
      label: "Updated",
      show: true,
    })
    expect(resolveLastUpdated({ ...input, lastUpdated: { enabled: false } }).show).toBe(false)
  })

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
