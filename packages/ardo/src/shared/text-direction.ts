/** Base direction of a locale's text, as written to `<html dir>`. */
export type ArdoTextDirection = "ltr" | "rtl"

type TextInfo = { direction?: string }
/** `getTextInfo()` replaced the older `textInfo` getter; some engines still have neither. */
type LocaleWithTextInfo = Intl.Locale & { getTextInfo?: () => TextInfo; textInfo?: TextInfo }

// Used only where Intl.Locale has no text info.
const RTL_SCRIPTS = new Set(["Adlm", "Arab", "Hebr", "Mand", "Nkoo", "Rohg", "Syrc", "Thaa"])
const RTL_LANGUAGES = new Set([
  "ar",
  "arc",
  "ckb",
  "dv",
  "fa",
  "he",
  "iw",
  "ks",
  "ps",
  "sd",
  "syr",
  "ug",
  "ur",
  "yi",
])

/** Text direction of a locale id such as `ar`, `he-IL`, or `az-Arab`. */
export function getTextDirection(locale: string): ArdoTextDirection {
  let parsed: LocaleWithTextInfo
  try {
    parsed = new Intl.Locale(locale) as LocaleWithTextInfo
  } catch {
    const language = locale.split(/[-_]/u)[0]?.toLowerCase() ?? ""
    return RTL_LANGUAGES.has(language) ? "rtl" : "ltr"
  }
  const direction = (parsed.getTextInfo?.() ?? parsed.textInfo)?.direction
  if (direction === "rtl" || direction === "ltr") return direction
  if (parsed.script != null) return RTL_SCRIPTS.has(parsed.script) ? "rtl" : "ltr"
  return RTL_LANGUAGES.has(parsed.language) ? "rtl" : "ltr"
}

type LocaleDirections = { locales: ReadonlyArray<{ id: string; dir?: ArdoTextDirection }> }

/** A configured locale's `dir`, or the direction its id implies. */
export function resolveTextDirection(
  locale: string,
  i18n?: false | LocaleDirections
): ArdoTextDirection {
  const configured = i18n === false ? undefined : i18n?.locales.find(({ id }) => id === locale)
  return configured?.dir ?? getTextDirection(locale)
}
