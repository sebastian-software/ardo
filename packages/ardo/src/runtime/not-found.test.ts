import { describe, expect, it } from "vitest"

import { resolveNotFoundLocation, withNotFoundTitle } from "./not-found"

const config = {
  base: "/project/",
  deploymentBase: "/project/",
  lang: "en",
  i18n: { defaultLocale: "en", locales: [{ id: "en" }, { id: "de" }] },
  versioning: {
    current: "v6",
    directories: ["guide"],
    versions: [
      { id: "v6", path: "/project/v6/" },
      { id: "v5", path: "/project/v5/" },
    ],
  },
}

describe("the missing page address", () => {
  it.each([
    ["/project/v6/de/missing/", { base: "/project/", locale: "de", path: "/de/missing" }],
    ["/project/de/missing/", { base: "/project/", locale: "de", path: "/de/missing" }],
    ["/project/v60/de/missing/", { base: "/project/", locale: "en", path: "/v60/de/missing" }],
    ["/project/404.html", { base: "/project/", locale: "en", path: "/404" }],
  ])("resolves %s relative to the deployment", (pathname, expected) => {
    expect(resolveNotFoundLocation(pathname, config)).toStrictEqual(expected)
  })

  it.each([
    ["/project//evil.example/en/phish", "/evil.example/en/phish"],
    ["/project/v6//evil.example/de/phish/", "/evil.example/de/phish"],
    ["//project///evil.example//de/phish", "/evil.example/de/phish"],
  ])("collapses repeated slashes in %s so links stay on the site", (pathname, path) => {
    expect(resolveNotFoundLocation(pathname, config).path).toBe(path)
  })

  it("uses the requested version as the link base on fully versioned sites", () => {
    expect(
      resolveNotFoundLocation("/project/v5/de/missing/", {
        ...config,
        base: "/project/v6/",
        versioning: { current: "v6", versions: config.versioning.versions },
      })
    ).toStrictEqual({ base: "/project/v5/", locale: "de", path: "/de/missing" })
  })

  it("keeps the existing metadata when replacing the site title", () => {
    const link = { tagName: "link", href: "/rss", rel: "alternate", title: "Feed" } as const
    expect(withNotFoundTitle([link, { title: "Docs" }], "Seite nicht gefunden")).toStrictEqual([
      { title: "Seite nicht gefunden | Docs" },
      link,
    ])
  })
})
