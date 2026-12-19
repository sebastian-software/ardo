import type { ReactNode } from "react"

import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { useArdoContext, useArdoSidebar } from "../runtime/hooks"
import { ArdoPageProvider } from "../runtime/page"
import { ArdoRoot } from "./ArdoRoot"
import { ArdoGeneratedSidebar } from "./GeneratedSidebar"
import { ArdoGeneratedSidebarRecorderContext } from "./generated-sidebar-data"
import { ArdoSidebar, ArdoSidebarLink, ArdoSidebarSection } from "./Sidebar"

vi.mock("virtual:ardo/search-index", () => ({ default: [] }))
vi.mock("virtual:ardo/generated-sidebars", () => ({
  sections: { guide: "/guide/start" },
  sidebars: { guide: [{ text: "Start", to: "/guide/start" }] },
  loaders: {},
}))

const config = { title: "Docs" }

/** The `match` from the documented recipe: the home page plus the section's own paths. */
function matchHomeAndGuide(pathname: string): boolean {
  return pathname === "/" || pathname === "/guide" || pathname.startsWith("/guide/")
}

function SidebarItemsProbe() {
  const { sidebarSection } = useArdoContext()
  return (
    <>
      <p>
        Sidebar:{" "}
        {useArdoSidebar()
          .map((item) => item.text)
          .join(", ")}
      </p>
      <p>Section: {JSON.stringify(sidebarSection ?? null)}</p>
    </>
  )
}

function renderHome(sidebar: ReactNode) {
  const recorded: string[] = []
  const html = renderToStaticMarkup(
    <ArdoGeneratedSidebarRecorderContext value={(key) => recorded.push(key)}>
      <ArdoPageProvider path="/" component={SidebarItemsProbe}>
        <ArdoRoot config={config} sidebar={sidebar} />
      </ArdoPageProvider>
    </ArdoGeneratedSidebarRecorderContext>
  )
  return { html, recorded }
}

describe("useArdoSidebar() and sidebarSection on the bare home page", () => {
  it("reads no generated sidebar and has no section when no section matches the page", () => {
    const { html, recorded } = renderHome(
      <ArdoSidebar>
        <ArdoSidebarSection id="guide" label="Guide" to="/guide/start">
          <ArdoSidebarLink to="/guide/overview">Overview</ArdoSidebarLink>
          <ArdoGeneratedSidebar section="guide" />
        </ArdoSidebarSection>
      </ArdoSidebar>
    )

    expect(html).toContain("<p>Sidebar: </p>")
    expect(html).toContain("<p>Section: null</p>")
    expect(recorded).toStrictEqual([])
  })

  // The recipe in the upgrade guide and in Layout & Navigation.
  it("returns the section and its generated items when its match includes the home page", () => {
    const { html, recorded } = renderHome(
      <ArdoSidebar>
        <ArdoSidebarSection id="guide" label="Guide" to="/guide/start" match={matchHomeAndGuide}>
          <ArdoSidebarLink to="/guide/overview">Overview</ArdoSidebarLink>
          <ArdoGeneratedSidebar section="guide" />
        </ArdoSidebarSection>
      </ArdoSidebar>
    )

    expect(html).not.toContain("ardo-sidebar")
    expect(html).toContain("<p>Sidebar: Overview, Start</p>")
    expect(html).toContain(
      "<p>Section: {&quot;text&quot;:&quot;Guide&quot;,&quot;to&quot;:&quot;/guide/start&quot;}</p>"
    )
    // Recorded on the server, so the browser loads the tree before it hydrates.
    expect(recorded).toStrictEqual(["guide"])
  })
})
