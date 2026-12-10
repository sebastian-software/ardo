import { describe, expect, it } from "vitest"

import type { ArdoConfig } from "./types"

import { resolveConfig } from "./index"
import { suggestOptionName } from "./option-keys"

/** A config as a JavaScript or computed export would pass it, without literal type checks. */
function resolveUnchecked(config: Record<string, unknown>) {
  return () => resolveConfig({ title: "Test", ...config } as ArdoConfig, "/project")
}

describe("nested option keys", () => {
  it.each([
    [{ seo: { siteMap: true } }, 'seo has unknown option "siteMap". Did you mean "sitemap"?'],
    [
      { seo: { sitemap: { exlude: ["/drafts"] } } },
      'seo.sitemap has unknown option "exlude". Did you mean "exclude"?',
    ],
    [
      { seo: { robots: { contentSignals: { aiTraining: false } } } },
      'seo.robots.contentSignals has unknown option "aiTraining". Did you mean "aiTrain"?',
    ],
    [
      { linkCheck: { enable: false } },
      'linkCheck has unknown option "enable". Did you mean "enabled"?',
    ],
    [
      { navigation: { viewTransition: true } },
      'navigation has unknown option "viewTransition". Did you mean "viewTransitions"?',
    ],
    [
      { markdown: { lineNumber: true } },
      'markdown has unknown option "lineNumber". Did you mean "lineNumbers"?',
    ],
    [{ markdown: { toc: { levels: [2, 4] } } }, 'markdown.toc has unknown option "levels".'],
    [
      {
        versioning: {
          directory: ["guide"],
          current: "v2",
          versions: [{ id: "v2", path: "/v2/" }],
        },
      },
      'versioning has unknown option "directory". Did you mean "directories"?',
    ],
    [
      { i18n: { defaultLocale: "en", locales: [{ id: "en", lable: "English" }] } },
      'i18n.locales[] has unknown option "lable". Did you mean "label"?',
    ],
    [
      { validation: { frontmatter: { unknwon: "error" } } },
      'validation.frontmatter has unknown option "unknwon". Did you mean "unknown"?',
    ],
    [{ sidebar: { order: ["guide"] } }, 'sidebar has unknown option "order".'],
  ])("rejects %j", (config, message) => {
    expect(resolveUnchecked(config)).toThrow(message)
  })

  it("accepts every documented key, including Ferromark pass-through options", () => {
    expect(
      resolveUnchecked({
        seo: {
          llms: { pages: false },
          sitemap: { exclude: ["/drafts"] },
          robots: { contentSignals: { aiTrain: false } },
          agentSkills: { directory: "skills" },
        },
        linkCheck: { enabled: true, checkAnchors: false },
        navigation: { viewTransitions: true },
        markdown: { lineNumbers: true, toc: { level: [2, 4] }, footnotes: true, passes: [] },
        sidebar: { sectionOrder: ["guide"] },
        validation: { frontmatter: { unknown: "warn" } },
      })
    ).not.toThrow()
  })

  it("reports every problem, image errors included, in one aggregated error", () => {
    expect(
      resolveUnchecked({
        images: { widths: [0], placeholder: "yes" },
        linkCheck: { enable: false },
      })
    ).toThrow(
      [
        "[ardo] Invalid config:",
        '- linkCheck has unknown option "enable". Did you mean "enabled"?',
        "- images.widths must be positive integers no greater than 8192.",
        "- images.placeholder must be true or false.",
      ].join("\n")
    )
  })
})

describe("suggestOptionName", () => {
  it("ignores case and skips names that are too far from any candidate", () => {
    expect(suggestOptionName("SiteURL", ["siteUrl", "title"])).toBe("siteUrl")
    expect(suggestOptionName("theme", ["siteUrl", "title"])).toBeUndefined()
  })
})
