import { afterEach, describe, expect, it } from "vitest"

import { getTextDirection, resolveTextDirection } from "./text-direction"

const RealLocale = Intl.Locale

/** Replace Intl.Locale with one that parses like the real one but reports `info` for text info. */
function stubLocale(info: (locale: Intl.Locale) => object) {
  function FakeLocale(tag: string) {
    const real = new RealLocale(tag)
    return { language: real.language, script: real.script, ...info(real) }
  }
  Object.assign(Intl, { Locale: FakeLocale })
}

describe("getTextDirection", () => {
  afterEach(() => {
    Object.assign(Intl, { Locale: RealLocale })
  })

  it("reads the direction from Intl.Locale", () => {
    expect(getTextDirection("ar")).toBe("rtl")
    expect(getTextDirection("he-IL")).toBe("rtl")
    expect(getTextDirection("az-Arab")).toBe("rtl")
    expect(getTextDirection("en")).toBe("ltr")
    expect(getTextDirection("de")).toBe("ltr")
  })

  it("prefers getTextInfo() and supports the older textInfo getter", () => {
    stubLocale(() => ({
      getTextInfo: () => ({ direction: "rtl" }),
      textInfo: { direction: "ltr" },
    }))
    expect(getTextDirection("en")).toBe("rtl")

    stubLocale(() => ({ textInfo: { direction: "rtl" } }))
    expect(getTextDirection("en")).toBe("rtl")
  })

  it("falls back to known right-to-left languages and scripts without text info", () => {
    stubLocale(() => ({}))
    expect(getTextDirection("ar")).toBe("rtl")
    expect(getTextDirection("fa-IR")).toBe("rtl")
    expect(getTextDirection("ur")).toBe("rtl")
    expect(getTextDirection("az-Arab")).toBe("rtl")
    expect(getTextDirection("sr-Latn")).toBe("ltr")
    expect(getTextDirection("en")).toBe("ltr")
  })

  it("falls back for ids Intl.Locale rejects", () => {
    expect(getTextDirection("he_IL")).toBe("rtl")
    expect(getTextDirection("en_US")).toBe("ltr")
  })
})

describe("resolveTextDirection", () => {
  it("prefers a configured locale dir over the derived one", () => {
    const i18n = { locales: [{ id: "en" }, { id: "ar" }, { id: "farsi", dir: "rtl" as const }] }
    expect(resolveTextDirection("ar", i18n)).toBe("rtl")
    expect(resolveTextDirection("farsi", i18n)).toBe("rtl")
    expect(resolveTextDirection("farsi")).toBe("ltr")
    expect(resolveTextDirection("he", false)).toBe("rtl")
  })
})
