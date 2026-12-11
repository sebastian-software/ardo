import { defineArdoConfig } from "ardo/config"

export default defineArdoConfig({
  title: "RTL fixture",
  i18n: {
    defaultLocale: "en",
    // Arabic needs no `dir`: Ardo reads its direction from Intl.Locale.
    locales: [
      { id: "en", label: "English" },
      { id: "ar", label: "العربية" },
    ],
  },
})
