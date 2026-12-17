import { describe, expect, it } from "vitest"

import {
  getLocaleFromPath,
  getLocalizedPath,
  getVersionHref,
  getVersionStartHref,
} from "./version-path"

describe("getLocalizedPath", () => {
  it("replaces the visible locale while preserving the equivalent nested route", () => {
    expect(getLocalizedPath("/v3/en/guide/getting-started", "en", "de")).toBe(
      "/v3/de/guide/getting-started"
    )
  })

  it("keeps paths that do not contain the active locale unchanged", () => {
    expect(getLocalizedPath("/guide/getting-started", "en", "de")).toBe("/guide/getting-started")
  })

  it.each(["//evil.example/en/phish", "/\\evil.example/en/phish", "///evil.example//en/phish"])(
    "never turns %s into a protocol-relative URL",
    (pagePath) => {
      expect(getLocalizedPath(pagePath, "en", "de")).toBe("/evil.example/de/phish")
    }
  )

  it("chooses the first locale segment when a nested route uses a locale id", () => {
    expect(getLocaleFromPath("/v3/de/guide/en/example", ["en", "de"])).toBe("de")
  })
})

it("removes locale prefixes for older unlocalized versions and selects a supported target locale", () => {
  expect(getVersionHref("/de/guide/setup", "/v5/", { locale: "de", locales: [] })).toBe(
    "/v5/guide/setup"
  )
  expect(getVersionHref("/de/guide/setup", "/v6/", { locale: "de", locales: ["en", "fr"] })).toBe(
    "/v6/en/guide/setup"
  )
  expect(getVersionHref("/guide/setup", "/v6/", { locales: ["en"] })).toBe("/v6/en/guide/setup")
  expect(getVersionHref("/de", "/v5/", { locale: "de", locales: [] })).toBe("/v5/")
})

it.each(["//evil.example/en/phish", "/\\evil.example/en/phish"])(
  "keeps the version address of %s on the site",
  (pagePath) => {
    expect(getVersionHref(pagePath, "/")).toBe("/evil.example/en/phish")
    expect(getVersionHref(pagePath, "/v6/", { locale: "en", locales: ["en", "de"] })).toBe(
      "/v6/en/evil.example/en/phish"
    )
  }
)

describe("getVersionStartHref", () => {
  it("uses the archived version's root for an unlocalized version", () => {
    expect(getVersionStartHref({ path: "/v5/", locales: [] }, "de", { trailingSlash: true })).toBe(
      "/v5/"
    )
  })

  it("preserves supported locales and otherwise picks the first available locale", () => {
    const version = { path: "/docs/v6/", locales: ["en", "de"] }
    expect(getVersionStartHref(version, "de", { trailingSlash: true })).toBe("/docs/v6/de/")
    expect(getVersionStartHref(version, "fr", { trailingSlash: false })).toBe("/docs/v6/en")
    expect(getVersionStartHref(version, undefined, {})).toBe("/docs/v6/en/")
  })

  it("retains the active locale when the target does not declare supported locales", () => {
    expect(getVersionStartHref({ path: "/v2/" }, "de", {})).toBe("/v2/de/")
  })

  it("keeps the deployment root's slash", () => {
    expect(
      getVersionStartHref({ path: "/docs/" }, undefined, {
        trailingSlash: false,
        deploymentBase: "/docs/",
      })
    ).toBe("/docs/")
  })
})
