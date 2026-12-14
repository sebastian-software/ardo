import { createHash } from "node:crypto"
import { writeFile } from "node:fs/promises"
import path from "node:path"
import { Readable } from "node:stream"
import type { ArdoServerRenderContext } from "ardo/runtime"
import { createServerI18nScope } from "@palamedes/runtime/server"
import {
  createStaticViteCatalogBootstrap,
  createViteCatalogDelivery,
} from "@palamedes/vite-plugin/delivery"

import { loadI18n, locales, resolveLocale } from "./i18n/runtime"

const scope = createServerI18nScope()
const clientDirectory = path.resolve("build/client")
// Assets follow Ardo's resolved base, shared by site pages and documentation.
// Vite's manifest stays at the client root, with asset paths relative to that base.
const assetDirectory = path.join(clientDirectory, import.meta.env.BASE_URL)
const deliveryOptions = {
  clientDirectory: assetDirectory,
  manifestName: path.relative(
    assetDirectory,
    path.join(clientDirectory, "palamedes-split-manifest.json")
  ),
  development: import.meta.env.DEV,
}
const delivery = createViteCatalogDelivery(deliveryOptions)

/** Keep one locale across SSR, then deliver its catalog dependencies before client modules. */
export async function withRenderContext({
  path: pathname,
  render,
  staticNotFound,
}: ArdoServerRenderContext) {
  // The renderer receives /de/news/... for site pages and /v6/de/guide/... for docs.
  const locale = resolveLocale(
    pathname.split("/").find((segment) => locales.some((candidate) => candidate === segment))
  )
  const i18n = await loadI18n(locale)
  const result = await scope.run(i18n, render)
  if (staticNotFound === true) return { ...result, html: await prepareStaticNotFound(result.html) }

  const document = Readable.from([result.html]).pipe(
    delivery.createDocumentTransform(delivery.getLocaleBinding(locale))
  )
  let html = ""
  for await (const chunk of document) html += String(chunk)
  return { ...result, html }
}

async function prepareStaticNotFound(html: string): Promise<string> {
  const assetBase = import.meta.env.BASE_URL
  const bootstrap = createStaticViteCatalogBootstrap({ ...deliveryOptions, assetBase })
  // This fallback contains only scripts rendered by the site shell. Bind the startup
  // to those exact script elements before the helper defers them for locale selection.
  const allowedScripts = Array.from(
    html.matchAll(/<script\b[^>]*>[\s\S]*?<\/script>/giu),
    ([script]) => `sha256-${createHash("sha256").update(script).digest("base64")}`
  )
  const result = bootstrap.transformDocument({
    html,
    allowedScripts,
    scriptLimits: { maxCount: 12, maxElementBytes: 16_384, maxTotalBytes: 32_768 },
    locale: { kind: "fallback", policyModule: `${assetBase}404-locale.js` },
  })
  await writeFile(path.join(assetDirectory, result.bootstrap.fileName), result.bootstrap.source)
  return result.html
}
