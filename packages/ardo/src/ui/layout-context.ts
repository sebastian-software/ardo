import { createContext, type ReactNode, use } from "react"

/** Which shell a page renders in: the docs shell or a bare marketing page. */
export type ArdoLayoutVariant = "bare" | "doc"

export const ArdoLayoutVariantContext = createContext<ArdoLayoutVariant>("doc")
export const ArdoRootContext = createContext(false)

/** Sidebar to reuse in the header's mobile navigation. */
export const ArdoMobileSidebarContext = createContext<ReactNode>(undefined)

export function useArdoLayoutVariant(): ArdoLayoutVariant {
  return use(ArdoLayoutVariantContext)
}
