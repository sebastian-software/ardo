import type { ReactNode } from "react"

import { prerender } from "react-dom/static"
import { paths } from "virtual:ardo/client-routes"
import virtualConfig from "virtual:ardo/config"
import { rootModule, routes } from "virtual:ardo/routes"

import type { SerializedClientConfig } from "../config/types"
import { buildPublicPath } from "../shared/route-identity"
import { absoluteSiteUrl } from "../config/site-url"

import { ArdoApp, ArdoPageScope } from "../runtime/app"
import { ArdoDocumentProvider } from "../runtime/document"
import { type ArdoDocumentIcons, ArdoDocumentIconsContext } from "../runtime/document-context"
import { resolveNavigationHead } from "../runtime/navigation"
import { routeHandleDiagnostics } from "../runtime/route-handle"
import {
  ArdoNotFoundDocumentContext,
  resolveNotFoundLocation,
  withNotFoundTitle,
} from "../runtime/not-found"
import { isArdoNotFound } from "../runtime/page-context"
import {
  ARDO_APP_ELEMENT_ID,
  ARDO_PAGE_DATA_ATTRIBUTE,
  type ArdoPageData,
  type LoadedRootModule,
  isDynamicRoute,
  matchRoute,
  resolvePage,
} from "../runtime/routing"
import { spellPagePath } from "../runtime/trailing-slash"
import { resolveTextDirection } from "../shared/text-direction"
import { ArdoGeneratedSidebarRecorderContext } from "../ui/generated-sidebar-data"
import { ArdoRootLayout } from "../ui/Layout"

/** The full route table, which only the server entry carries; the client gets its logical paths. */
export { routes }

const config: SerializedClientConfig = virtualConfig
const root: LoadedRootModule = rootModule

export type ArdoRenderAssets = {
  entry: string
  modulePreloads: string[]
  /**
   * URL of the page's own module chunk, also one of `modulePreloads`. The
   * client imports it directly; without it, the client loads the page through
   * the lazily imported loader table.
   */
  page?: string
  stylesheets: string[]
}

export type ArdoRenderOptions = {
  /**
   * The assets of a route. `sidebars` names the generated sidebars the page rendered, whose
   * modules the client loads before it hydrates.
   */
  assets: (routeId: string | undefined, sidebars?: readonly string[]) => ArdoRenderAssets
  base: string
  /** Render the not-found page instead of looking up a route. */
  notFound?: boolean
}

export type ArdoRenderResult = { html: string; routeId?: string; status: number }

/** Paths of every route that has a single page to prerender. */
export function getStaticPaths(): string[] {
  return routes.filter((route) => !isDynamicRoute(route)).map((route) => route.path)
}

/** Render a complete HTML document for a page path without the base path. */
export async function renderPage(
  path: string,
  options: ArdoRenderOptions
): Promise<ArdoRenderResult> {
  const { page, locale } = await resolveServerPage(path, options)
  const Layout = root.Layout ?? ArdoRootLayout
  const navigation = resolveNavigationHead(config.navigation, {
    deploymentBase: config.deploymentBase,
    dev: import.meta.env.DEV,
  })
  const { body, icons, sidebars, notFoundTitle } = await renderBody(
    // The client derives its links from the same logical paths.
    <ArdoApp config={config} page={page} paths={paths} root={root} />
  )
  const assets = options.assets(page.data.routeId, sidebars)
  const shell = await renderToHtml(
    <ArdoDocumentProvider
      value={{
        entry: assets.entry,
        meta: isArdoNotFound(page.error) ? withNotFoundTitle(page.meta, notFoundTitle) : page.meta,
        modulePreloads: assets.modulePreloads,
        stylesheets: assets.stylesheets,
        lang: locale ?? config.lang,
        dir: resolveTextDirection(locale ?? config.lang, config.i18n),
        iconBasePath: config.deploymentBase,
        ...(navigation === undefined ? {} : { navigation }),
        ...icons,
      }}
    >
      {/* The shell renders on the server only; it reads the page it wraps but does not hydrate. */}
      <ArdoPageScope config={config} page={page}>
        <Layout>
          <div
            id={ARDO_APP_ELEMENT_ID}
            style={{ display: "contents" }}
            {...{ [ARDO_PAGE_DATA_ATTRIBUTE]: serializePageData(page.data, assets, sidebars) }}
          />
        </Layout>
      </ArdoPageScope>
    </ArdoDocumentProvider>
  )
  const html = insertAppHtml(shell, body)
  return {
    html: html.startsWith("<!DOCTYPE") ? html : `<!DOCTYPE html>${html}`,
    routeId: page.data.routeId,
    status: page.error == null ? 200 : (page.data.error?.status ?? 500),
  }
}

const reportedRouteHandleDiagnostics = new Set<string>()

function reportRouteHandle(routeId: string, value: unknown): void {
  for (const diagnostic of routeHandleDiagnostics(value)) {
    const message = `[ardo] ${routeId}: ${diagnostic}`
    if (reportedRouteHandleDiagnostics.has(message)) continue
    reportedRouteHandleDiagnostics.add(message)
    console.warn(message)
  }
}

async function resolveServerPage(path: string, options: ArdoRenderOptions) {
  // `/guide/` and `/guide` are the same page; components see one path.
  const pagePath = path.length > 1 ? path.replace(/\/+$/u, "") : path
  const route = options.notFound === true ? undefined : matchRoute(routes, pagePath)
  const missingLocation =
    route == null
      ? resolveNotFoundLocation(`${options.base.slice(0, -1)}${pagePath}`, config)
      : undefined
  const page = await resolvePage({
    base: missingLocation?.base ?? options.base,
    path: missingLocation?.path ?? pagePath,
    root,
    route,
    siteTitle: config.title,
  })
  if (options.notFound === true) page.data.staticNotFound = true
  if (import.meta.env.DEV && route != null) reportRouteHandle(route.id, page.handle)
  appendAgentLinks(page, config)
  const locale = missingLocation?.locale ?? applyLocaleMetadata(page, options.base)
  return { page, locale }
}

function appendAgentLinks(
  page: Awaited<ReturnType<typeof resolvePage>>,
  { agentDiscoveryUrl, siteUrl }: SerializedClientConfig
): void {
  if (agentDiscoveryUrl !== undefined)
    page.meta.push({ tagName: "link", rel: "ard", href: agentDiscoveryUrl })
  if (page.markdownPath !== undefined) {
    page.meta.push({
      tagName: "link",
      rel: "alternate",
      type: "text/markdown",
      href: absoluteSiteUrl(page.markdownPath, siteUrl ?? ""),
    })
  }
}

/**
 * Page data for the client, with the URL of the page's own chunk when the build has one, and the
 * generated sidebars the page rendered.
 */
function serializePageData(
  data: ArdoPageData,
  assets: ArdoRenderAssets,
  sidebars: string[]
): string {
  return JSON.stringify({
    ...data,
    ...(assets.page == null ? {} : { module: assets.page }),
    ...(sidebars.length === 0 ? {} : { sidebars }),
  })
}

/** Render to a complete HTML string, waiting for every suspended component. */
async function renderToHtml(element: ReactNode): Promise<string> {
  const { prelude } = await prerender(element, {
    onError() {
      // The caller reports the failure once, with the route and source file.
    },
  })
  return new Response(prelude).text()
}

/** Place the separately rendered page inside the shell's empty app element. */
function insertAppHtml(shell: string, body: string): string {
  const start = shell.indexOf(`<div id="${ARDO_APP_ELEMENT_ID}"`)
  const end = start === -1 ? -1 : shell.indexOf("></div>", start)
  if (end === -1) {
    throw new Error("[ardo] The root Layout must render the page it receives as children.")
  }
  const openTagEnd = end + 1
  return `${shell.slice(0, openTagEnd)}${body}${shell.slice(openTagEnd)}`
}

const routesByLogicalPath = new Map(
  config.i18n === false
    ? []
    : routes.map((route) => [route.logicalPath ?? route.path, route] as const)
)

function translationHref(id: string, routePath: string, base: string) {
  const logicalPath = `/${id}${routePath === "/" ? "" : routePath}`
  const route = routesByLogicalPath.get(logicalPath)
  if (route == null || route.fallbackLocale != null) return
  const publicPath =
    route.publicPath ?? buildPublicPath({ basePath: base, localeId: id, routePath })
  return absoluteSiteUrl(
    spellPagePath(publicPath, config.trailingSlash, config.deploymentBase),
    config.siteUrl ?? ""
  )
}

function applyLocaleMetadata(
  page: Awaited<ReturnType<typeof resolvePage>>,
  base: string
): string | undefined {
  const i18n = config.i18n
  if (i18n === false) return
  const { path, fallbackLocale } = page.data
  const locale = i18n.locales.find((entry) => entry.id === path.split("/")[1])?.id
  if (locale == null || page.error != null || (!config.siteUrl && fallbackLocale == null))
    return locale

  const routePath = path.slice(locale.length + 1) || "/"
  const canonical = translationHref(fallbackLocale ?? locale, routePath, base)
  if (fallbackLocale != null) {
    page.meta = page.meta.filter((meta) => !("rel" in meta && meta.rel === "canonical"))
  }
  if (canonical != null && !page.meta.some((meta) => "rel" in meta && meta.rel === "canonical")) {
    page.meta.push({ tagName: "link", rel: "canonical", href: canonical })
  }
  for (const id of [...i18n.locales.map((entry) => entry.id), "x-default"]) {
    const url = translationHref(id === "x-default" ? i18n.defaultLocale : id, routePath, base)
    if (url != null) page.meta.push({ tagName: "link", rel: "alternate", hrefLang: id, href: url })
  }
  return locale
}

/** Render the page tree, collecting the icons the shell links and the sidebars the page reads. */
async function renderBody(element: ReactNode) {
  let icons: ArdoDocumentIcons = {}
  const sidebars = new Set<string>()
  let notFoundTitle: string | undefined
  const body = await renderToHtml(
    <ArdoDocumentIconsContext
      value={(value) => {
        icons = value
      }}
    >
      <ArdoGeneratedSidebarRecorderContext value={(key) => sidebars.add(key)}>
        <ArdoNotFoundDocumentContext
          value={{
            recordTitle(value) {
              notFoundTitle = value
            },
          }}
        >
          {element}
        </ArdoNotFoundDocumentContext>
      </ArdoGeneratedSidebarRecorderContext>
    </ArdoDocumentIconsContext>
  )
  return { body, icons, sidebars: [...sidebars].sort(), notFoundTitle }
}
