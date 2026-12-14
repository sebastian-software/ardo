import type { I18nConfig } from "./types"

export function resolveI18nConfig(i18n: false | I18nConfig | undefined): false | I18nConfig {
  if (i18n == null || i18n === false) {
    return false
  }

  return {
    defaultLocale: i18n.defaultLocale,
    ...(i18n.fallback === "defaultLocale" ? { fallback: i18n.fallback } : {}),
    ...(i18n.prefixDefaultLocale === false ? { prefixDefaultLocale: false } : {}),
    ...(i18n.redirectUnlocalized === true ? { redirectUnlocalized: true } : {}),
    locales: i18n.locales.map((locale) => ({
      ...locale,
      label: locale.label ?? locale.id,
    })),
  }
}

export function getDefaultLocaleId(i18n: false | I18nConfig): string | undefined {
  return i18n === false ? undefined : i18n.defaultLocale
}

/** URL segment for a locale, which can differ from its identity. */
export function getLocalePrefix(
  i18n: false | I18nConfig | undefined,
  localeId: string | undefined
): string | undefined {
  return i18n && i18n.prefixDefaultLocale === false && localeId === i18n.defaultLocale
    ? undefined
    : localeId
}
