import { createContext, type ReactNode, use } from "react"

import type { ArdoScrollMode } from "./Layout"

/** Which shell a page renders in: the docs shell or a bare marketing page. */
export type ArdoLayoutVariant = "bare" | "doc"

export const ArdoLayoutVariantContext = createContext<ArdoLayoutVariant>("doc")

/** Whether the docs shell scrolls its own scroller on wide viewports or always the document. */
export const ArdoLayoutScrollModeContext = createContext<ArdoScrollMode>("viewport")
export const ArdoRootContext = createContext(false)

/** Sidebar to reuse in the header's mobile navigation. */
export const ArdoMobileSidebarContext = createContext<ReactNode>(undefined)

export function useArdoLayoutVariant(): ArdoLayoutVariant {
  return use(ArdoLayoutVariantContext)
}

export function useArdoLayoutScrollMode(): ArdoScrollMode {
  return use(ArdoLayoutScrollModeContext)
}
