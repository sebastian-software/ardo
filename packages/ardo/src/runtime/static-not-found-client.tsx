import type { ReactNode } from "react"
import { createRoot } from "react-dom/client"

import type { SerializedClientConfig } from "../config/types"
import { resolveTextDirection } from "../shared/text-direction"
import {
  ArdoNotFoundDocumentContext,
  formatNotFoundTitle,
  resolveNotFoundLocation,
} from "./not-found"
import type { ArdoMetaDescriptor } from "./page-context"
import type { ArdoPageData } from "./routing"

/** Configure a fresh mount if this static fallback was rendered for a different URL. */
export function resolveStaticNotFound(data: ArdoPageData, config: SerializedClientConfig) {
  const { base, locale, path } = resolveNotFoundLocation(globalThis.location.pathname, config)
  if (path === data.path && base === data.base) return null

  return {
    data: { ...data, base, path, error: undefined },
    mount(
      container: HTMLElement,
      app: ReactNode,
      { meta, options }: { meta: ArdoMetaDescriptor[]; options: Parameters<typeof createRoot>[1] }
    ) {
      document.documentElement.lang = locale
      document.documentElement.dir = resolveTextDirection(locale, config.i18n)
      const updateTitle = (label?: string) => {
        document.title = formatNotFoundTitle(meta, label)
      }
      updateTitle()
      createRoot(container, options).render(
        <ArdoNotFoundDocumentContext value={{ updateTitle }}>{app}</ArdoNotFoundDocumentContext>
      )
    },
  }
}
