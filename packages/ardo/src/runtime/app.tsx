import { type ComponentType, type ReactNode, StrictMode, useMemo } from "react"

import type { ArdoConfig } from "../config/types"
import type { ArdoResolvedPage, LoadedRootModule } from "./routing"

import { createRouteHrefs, getRouteLinks } from "../shared/route-links"

import { resolveTextDirection } from "../shared/text-direction"
import { translationNotice } from "../ui/site-controls.css"
import { ArdoConfigProvider, useArdoLabels } from "./hooks"
import { ArdoPageProvider } from "./page"
import { isArdoNotFound } from "./page-context"
import {
  ArdoRouteHrefsContext,
  ArdoRoutePathsContext,
  ArdoTrailingSlashContext,
} from "./route-paths"

/**
 * The part of the page that hydrates: the root component around the page. A
 * missing page renders inside the root like any other page. An explicit non-404 error
 * replaces the root. Client exceptions use independent native recovery instead.
 */
export function ArdoPageTree({ config, page, root }: ArdoAppProps) {
  const keepsRoot = page.error == null || isArdoNotFound(page.error)
  const Root = keepsRoot ? (root.default ?? DefaultRoot) : page.component
  return (
    <ArdoPageScope config={config} page={page}>
      <Root />
    </ArdoPageScope>
  )
}

/**
 * The site config and the current page for everything inside: the page tree, and on the server
 * also the root's `Layout`, so the HTML shell can read the page it wraps.
 */
export function ArdoPageScope({
  config,
  page,
  children,
}: Omit<ArdoAppProps, "root"> & { children: ReactNode }) {
  const component = useMemo(
    () => withTranslationNotice(page.component, page.data.fallbackLocale, config?.i18n),
    [page.component, page.data.fallbackLocale, config?.i18n]
  )
  const tree = (
    <ArdoPageProvider
      base={page.data.base}
      component={component}
      error={page.error}
      frontmatter={page.frontmatter}
      handle={page.handle}
      path={page.data.path}
      source={page.source}
    >
      {children}
    </ArdoPageProvider>
  )
  return config == null ? tree : <ArdoConfigProvider config={config}>{tree}</ArdoConfigProvider>
}

function withTranslationNotice(
  Page: ComponentType,
  fallbackLocale: string | undefined,
  i18n: ArdoConfig["i18n"]
): ComponentType {
  if (fallbackLocale == null) return Page
  const dir = resolveTextDirection(fallbackLocale, i18n)
  return function UntranslatedPage() {
    const labels = useArdoLabels()
    return (
      <>
        <p className={translationNotice} role="note">
          {labels.siteControls.untranslatedPage}
        </p>
        <div lang={fallbackLocale} dir={dir}>
          <Page />
        </div>
      </>
    )
  }
}

/**
 * The React root both sides render. The server renders it on its own, so ids
 * from `useId` match what the client hydrates.
 *
 * `paths` holds the logical path of every route, from
 * `virtual:ardo/client-routes`. Both sides derive the link data from it with
 * the same function, so rendered `href`s match during hydration.
 */
export function ArdoApp({
  config,
  page,
  paths,
  root,
}: ArdoAppProps & { paths: readonly string[] }) {
  const routePaths = useMemo(() => getRouteLinks(paths, config).paths, [paths, config])
  const hrefs = useMemo(
    () => createRouteHrefs(paths, config, page.data.path),
    [paths, config, page.data.path]
  )
  return (
    <ArdoRoutePathsContext value={routePaths}>
      <ArdoRouteHrefsContext value={hrefs}>
        <ArdoTrailingSlashContext value={config?.trailingSlash}>
          <StrictMode>
            <ArdoPageTree config={config} page={page} root={root} />
          </StrictMode>
        </ArdoTrailingSlashContext>
      </ArdoRouteHrefsContext>
    </ArdoRoutePathsContext>
  )
}

type ArdoAppProps = {
  /** The site config from `virtual:ardo/config`; Ardo's entries always pass it. */
  config?: ArdoConfig
  page: ArdoResolvedPage
  root: LoadedRootModule
}

function DefaultRoot(): ReactNode {
  throw new Error(
    "[ardo] app/root.tsx must export a default root component. Delete the file to use <ArdoRoot />."
  )
}
