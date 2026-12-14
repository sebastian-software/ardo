import { renderToStaticMarkup } from "react-dom/server"
import { ArdoPageProvider } from "../runtime/page"
import { describe, expect, it } from "vitest"

import { ArdoProvider } from "../runtime/hooks"
import { ArdoRouteHrefsContext } from "../runtime/route-paths"
import { ArdoBreadcrumb } from "./Breadcrumb"

describe("ArdoBreadcrumb", () => {
  it.each(["/rust/configuration", "/rust/configuration/"])(
    "keeps the section and page visible at %s",
    (path) => {
      const view = renderToStaticMarkup(
        <ArdoPageProvider path={path}>
          <ArdoProvider
            config={{ title: "Docs" }}
            sidebar={[
              {
                text: "Rust",
                items: [{ text: "Configuration", link: "/rust/configuration/" }],
              },
            ]}
          >
            <ArdoBreadcrumb />
          </ArdoProvider>
        </ArdoPageProvider>
      )
      expect(view).toContain('aria-label="Breadcrumb"')
      expect(view).toContain("Rust")
      expect(view).toContain("Configuration")
    }
  )

  it("links the section and every linked ancestor while preserving route identity", () => {
    const root = "/fr/api-reference"
    const group = `${root}/collection/advanced`
    const view = renderToStaticMarkup(
      <ArdoPageProvider base="/docs/" path={`${group}/config`}>
        <ArdoRouteHrefsContext
          value={
            new Map([
              [root, "/docs/v6/fr/api-reference"],
              [group, "/docs/v6/fr/api-reference/collection/advanced"],
            ])
          }
        >
          <ArdoProvider
            config={{ title: "Docs" }}
            sidebarSection={{ text: "Référence de l’API", link: root }}
            sidebar={[
              { text: "Index", link: root },
              {
                text: "Types",
                items: [
                  {
                    text: "Configuration avancée",
                    link: group,
                    items: [{ text: "defineConfig()", link: `${group}/config` }],
                  },
                ],
              },
            ]}
          >
            <ArdoBreadcrumb />
          </ArdoProvider>
        </ArdoRouteHrefsContext>
      </ArdoPageProvider>
    )
    expect(view).toContain('href="/docs/v6/fr/api-reference/">Référence de l’API</a>')
    expect(view).toContain("<span>Types</span>")
    expect(view).toContain(
      'href="/docs/v6/fr/api-reference/collection/advanced/">Configuration avancée</a>'
    )
    expect(view).toContain('aria-current="page">defineConfig()</span>')
    expect(view.match(/<li\b/gu)).toHaveLength(4)
  })
})
