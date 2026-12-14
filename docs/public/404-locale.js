const locales = ["en", "de", "es", "fr"]

/** Choose the catalog from the requested address before the Ardo client starts. */
export async function resolveLocale({ pathname }) {
  const [, first, second] = pathname.split("/")
  if (locales.includes(first)) return first
  if (!/^v\d+$/u.test(first) || !locales.includes(second)) return "en"

  const manifest = await fetch(new URL("./versions.json", import.meta.url)).then((response) =>
    response.json()
  )
  return manifest.versions.some(({ path }) => pathname.startsWith(path)) ? second : "en"
}
