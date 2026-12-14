import type { ArdoRenderResult } from "../entries/server"

/**
 * Runtime exports for use in the app (browser + SSR React).
 * This module contains only React-compatible code with no Node.js-only dependencies.
 */

// React hooks and context
export {
  ArdoConfigProvider,
  ArdoContext,
  ArdoPageDataProvider,
  ArdoProvider,
  ArdoSiteConfigProvider,
  useArdoConfig,
  useArdoContext,
  useArdoLabels,
  useArdoPageData,
  useArdoSidebar,
  useArdoSiteConfig,
  useArdoTOC,
} from "./hooks"
export type { ArdoEditLink, ArdoEditLinkPage, ArdoSiteConfig } from "./hooks"

export { useArdoColorScheme, type ArdoColorScheme } from "./color-scheme"
export type { ArdoThemeMode, ArdoThemePreference } from "../ui/theme-mode"
export { useArdoLocale } from "./locale"
export type { ArdoRouteHandle } from "./route-handle"
export type { ArdoRootModule, ArdoRouteModule } from "./routing"

// Pages, links, and the HTML document
export { ArdoHead, ArdoScripts } from "./document"
export { ArdoActiveLink, ArdoLink, ArdoOutlet, ArdoPageProvider } from "./page"
export type { ArdoActiveLinkProps, ArdoLinkProps, ArdoPageProviderProps } from "./page"
export {
  navigateTo,
  resolveArdoHref,
  useArdoHref,
  useArdoPage,
  useArdoPath,
  useIsActivePath,
} from "./page-context"
export type { ArdoMetaDescriptor, ArdoMetaFunction, ArdoPage, ArdoPageError } from "./page-context"

// Client-safe sidebar utilities
export { findCurrentSidebarItem, getPrevNextLinks } from "./sidebar-utils"

/** Server-only context around one complete page render. Export this from `app/server.ts`. */
export type ArdoServerRenderContext = {
  path: string
  /** This render is for the shared static 404 artifact. */
  staticNotFound?: boolean
  render: () => Promise<ArdoRenderResult>
}

export type {
  ArdoClientRecovery,
  ArdoClientRecoveryContext,
  ArdoClientRecoveryOptions,
} from "./client-recovery"
