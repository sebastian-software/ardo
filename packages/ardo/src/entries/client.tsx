import { hydrateRoot } from "react-dom/client"
import { paths, rootModule } from "virtual:ardo/client-routes"
import virtualConfig from "virtual:ardo/config"
import { getLocalePrefix } from "../config/i18n"
import type { SerializedClientConfig } from "../config/types"

import { ArdoApp } from "../runtime/app"
import { reportClientRecoveryError, showClientRecovery } from "../runtime/client-recovery"
import { loadGeneratedSidebars } from "../ui/generated-sidebar-data"
import {
  ARDO_APP_ELEMENT_ID,
  ARDO_PAGE_DATA_ATTRIBUTE,
  type ArdoPageData,
  type ArdoPageRoute,
  type LoadedRootModule,
  type LoadedRouteModule,
  loadPageModule,
  resolvePage,
} from "../runtime/routing"

const config: SerializedClientConfig = virtualConfig
const root: LoadedRootModule = rootModule
const container = document.getElementById(ARDO_APP_ELEMENT_ID)
const pageData = container?.getAttribute(ARDO_PAGE_DATA_ATTRIBUTE)

if (
  !import.meta.env.DEV &&
  config.navigation?.prefetchNavigation === true &&
  HTMLScriptElement.supports?.("speculationrules") &&
  typeof IntersectionObserver === "function"
) {
  const start = () => {
    void import("../runtime/navigation-prefetch")
      .then(({ prefetchVisibleNavigation }) => prefetchVisibleNavigation(config.deploymentBase))
      .catch(() => {
        // Navigation remains available if the optional prefetch module fails to load.
      })
  }
  if (document.readyState === "complete") start()
  else globalThis.addEventListener("load", start, { once: true })
}

// Hydrate with the same route module the server rendered for this page. The
// entry knows the logical paths of all routes, not their modules.
if (container != null && pageData != null) {
  let homeHref = config.base ?? "/"
  let reportedFailure = false
  const recover = (preserveContent: boolean, error: unknown) => {
    if (!reportedFailure) {
      reportedFailure = true
      reportClientRecoveryError(error)
    }
    showClientRecovery({
      container,
      preserveContent,
      homeHref,
      customize: root.clientRecovery,
    })
  }
  let hydrating = false
  try {
    // The server wrote this description of the page it rendered.
    // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
    const renderedData = JSON.parse(pageData) as ArdoPageData
    const fallbackModule = renderedData.staticNotFound
      ? await import("../runtime/static-not-found-client")
      : null
    const fallback = fallbackModule?.resolveStaticNotFound(renderedData, config)
    const data = fallback?.data ?? renderedData
    if (typeof data.base === "string") homeHref = data.base
    const locale =
      config.i18n === false
        ? undefined
        : config.i18n?.locales.find(({ id }) => id === data.path?.split("/")[1])
    const localePrefix = getLocalePrefix(config.i18n, locale?.id)
    if (localePrefix != null) homeHref += `${localePrefix}/`
    const { routeId } = data
    // The entry holds no route table: a build names the page's own chunk, and
    // only pages without that URL fetch the loader table.
    const route: ArdoPageRoute | undefined =
      routeId == null
        ? undefined
        : {
            id: routeId,
            load: async () =>
              loadPageModule(
                { module: data.module, routeId },
                {
                  baseURI: document.baseURI,
                  events: globalThis,
                  importModule: async (url) =>
                    // The server wrote the URL of a page chunk Vite built.
                    // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
                    (await import(/* @vite-ignore */ url)) as LoadedRouteModule,
                  async importLoaders() {
                    const loaders = await import("virtual:ardo/page-loaders")
                    return loaders.default
                  },
                }
              ),
          }
    // The page's sidebar trees load with its module, so they hydrate as the server rendered them.
    const [page] = await Promise.all([
      resolvePage({ ...data, root, route, siteTitle: config.title }),
      loadGeneratedSidebars(Array.isArray(data.sidebars) ? data.sidebars : []),
    ])
    hydrating = true
    const app = <ArdoApp config={config} page={page} paths={paths} root={root} />
    const options = {
      onUncaughtError(error: unknown) {
        // Let React finish clearing the failed tree before mounting independent native controls.
        queueMicrotask(() => recover(false, error))
      },
    }
    if (fallback == null) hydrateRoot(container, app, options)
    else fallback.mount(container, app, { meta: page.meta, options })
  } catch (error) {
    recover(!hydrating, error)
  }
}
