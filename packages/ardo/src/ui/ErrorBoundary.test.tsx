import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { ArdoProvider, ArdoSiteConfigProvider } from "../runtime/hooks"
import { ArdoPageProvider } from "../runtime/page"
import type { ArdoPageError } from "../runtime/page-context"
import { ArdoErrorBoundary } from "./ErrorBoundary"
import { resolveArdoLabels } from "./labels"

const i18n = {
  defaultLocale: "en",
  locales: [{ id: "en" }, { id: "de" }],
}

function renderErrorPage(
  error: ArdoPageError,
  options: { path?: string; labels?: Parameters<typeof resolveArdoLabels>[0] } = {}
) {
  return renderToStaticMarkup(
    <ArdoPageProvider path={options.path ?? "/de/missing"} error={error}>
      <ArdoProvider config={{ title: "Docs", i18n }} sidebar={[]}>
        <ArdoSiteConfigProvider value={{ labels: resolveArdoLabels(options.labels) }}>
          <ArdoErrorBoundary />
        </ArdoSiteConfigProvider>
      </ArdoProvider>
    </ArdoPageProvider>
  )
}

describe("ArdoErrorBoundary", () => {
  it("shows the site's labels and links to the locale's home page", () => {
    const view = renderErrorPage(
      { status: 404, message: "No page at /de/missing" },
      {
        labels: {
          errorPage: {
            status: (status) => `Fehler ${String(status)}`,
            notFoundTitle: "Diese Seite hat sich verirrt",
            notFoundDescription: "Die Seite gibt es nicht.",
            home: "Zur Startseite",
          },
        },
      }
    )

    expect(view).toContain("Fehler 404")
    expect(view).toContain("Diese Seite hat sich verirrt")
    expect(view).toContain("Die Seite gibt es nicht.")
    expect(view).toMatch(/<a [^>]*href="\/de\/"[^>]*>Zur Startseite<\/a>/)
    expect(view).not.toContain("wandered off")
  })

  it("labels the reload button and error details", () => {
    const view = renderErrorPage(
      { status: 500, message: "Upstream failed" },
      { labels: { errorPage: { reload: "Neu laden", details: "Technische Details" } } }
    )

    expect(view).toContain(">Neu laden</button>")
    expect(view).toContain(">Technische Details</summary>")
    expect(view).toContain("Upstream failed")
  })

  it("keeps explicit props ahead of labels", () => {
    const view = renderToStaticMarkup(
      <ArdoPageProvider error={{ status: 404 }}>
        <ArdoErrorBoundary notFound={{ title: "Gone", homeHref: "/start" }} />
      </ArdoPageProvider>
    )

    expect(view).toContain("Error 404")
    expect(view).toContain(">Gone</h1>")
    expect(view).toMatch(/<a [^>]*href="\/start\/"[^>]*>Back to home<\/a>/)
  })
})
