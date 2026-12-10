import { describe, expect, it } from "vitest"

import { formatTitleFromName } from "./title-case"

describe("formatTitleFromName", () => {
  it("replaces separators and capitalizes each word", () => {
    expect(formatTitleFromName("getting-started")).toBe("Getting Started")
    expect(formatTitleFromName("api_reference")).toBe("Api Reference")
    expect(formatTitleFromName("v2-migration")).toBe("V2 Migration")
  })

  it("keeps letters after non-ASCII characters lowercase", () => {
    expect(formatTitleFromName("einführung")).toBe("Einführung")
    expect(formatTitleFromName("über-uns")).toBe("Über Uns")
    expect(formatTitleFromName("naïve-bayes")).toBe("Naïve Bayes")
    expect(formatTitleFromName("naïve")).toBe("Naïve")
    expect(formatTitleFromName("ćwiczenia_łatwe")).toBe("Ćwiczenia Łatwe")
    expect(formatTitleFromName("ελληνικά")).toBe("Ελληνικά")
  })

  it("does not split words at apostrophes or digits", () => {
    expect(formatTitleFromName("don't-panic")).toBe("Don't Panic")
    expect(formatTitleFromName("3d-models")).toBe("3d Models")
  })

  it("still starts a word after other punctuation", () => {
    expect(formatTitleFromName("node.js")).toBe("Node.Js")
    expect(formatTitleFromName("(draft)")).toBe("(Draft)")
  })
})
