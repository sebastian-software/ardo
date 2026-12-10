import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { ArdoSiteConfigProvider } from "../../runtime/hooks"
import { ArdoPageProvider } from "../../runtime/page"
import { resolveArdoLabels } from "../labels"
import { ArdoFeatureCard } from "./Features"

describe("ArdoFeatureCard", () => {
  it("names the default link after its card", () => {
    const view = renderToStaticMarkup(
      <ArdoPageProvider>
        <ArdoFeatureCard title="Search" link="/guide/search">
          Find pages fast.
        </ArdoFeatureCard>
      </ArdoPageProvider>
    )

    expect(view).toMatch(/<a [^>]*aria-label="Learn more about Search"[^>]*>Learn more<\/a>/)
  })

  it("translates the default link through the site labels", () => {
    const labels = resolveArdoLabels({
      features: {
        learnMore: "Mehr erfahren",
        learnMoreAbout: (title) => `Mehr erfahren über ${title}`,
      },
    })
    const view = renderToStaticMarkup(
      <ArdoSiteConfigProvider value={{ labels }}>
        <ArdoFeatureCard title="Suche" link="/guide/search">
          Seiten schnell finden.
        </ArdoFeatureCard>
      </ArdoSiteConfigProvider>
    )

    expect(view).toMatch(/aria-label="Mehr erfahren über Suche"[^>]*>Mehr erfahren<\/a>/)
  })

  it("keeps custom link text as the link's own name", () => {
    const view = renderToStaticMarkup(
      <ArdoFeatureCard title="Search" link="/guide/search" linkText="Read the search guide">
        Find pages fast.
      </ArdoFeatureCard>
    )

    expect(view).toContain(">Read the search guide</a>")
    expect(view).not.toContain("aria-label")
  })
})
