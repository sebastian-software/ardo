import { createContext } from "react"

// The root's error boundary reads these on every page. The 404 helpers in `not-found.ts` serve
// only the server and the static 404 page, so every page doesn't load them.
export const DEFAULT_NOT_FOUND_TITLE = "Page not found"

export const ArdoNotFoundDocumentContext = createContext<{
  recordTitle?: (label: string) => void
  updateTitle?: (label: string) => void
} | null>(null)
