import type { ReactNode } from "react"

import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { ArdoConfigProvider, useArdoSidebar } from "../runtime/hooks"
import { ArdoOutlet, ArdoPageProvider } from "../runtime/page"
import { ArdoRoot } from "./ArdoRoot"
import { ArdoFooter } from "./Footer"
import { ArdoHeader } from "./Header"
import { ArdoSidebar, ArdoSidebarLink, ArdoSidebarSection } from "./Sidebar"

vi.mock("virtual:ardo/search-index", () => ({ default: [] }))

const config = { title: "Docs" }

function DocsSidebar() {
  return (
    <ArdoSidebar>
      <ArdoSidebarLink to="/guide">Guide</ArdoSidebarLink>
    </ArdoSidebar>
  )
}

function MySidebar() {
  return <nav>Links</nav>
}

function ProductionSidebar() {
  return null
}

function Banner() {
  return <p>Banner</p>
}

function GuideArticle() {
  return <article>Guide article</article>
}

function SidebarItemsProbe() {
  return (
    <p>
      Sidebar:{" "}
      {useArdoSidebar()
        .map((item) => item.text)
        .join(", ")}
    </p>
  )
}

function renderRoot(element: ReactNode): string {
  return renderToStaticMarkup(
    <ArdoPageProvider path="/guide" component={GuideArticle}>
      {element}
    </ArdoPageProvider>
  )
}

describe("ArdoRoot page content", () => {
  it("renders a notice after the page alongside explicit header and footer children", () => {
    const view = renderRoot(
      <ArdoRoot config={config}>
        <ArdoHeader />
        <ArdoFooter message="MIT" />
        <p>Cookie notice</p>
      </ArdoRoot>
    )

    expect(view).toContain("<article>Guide article</article><p>Cookie notice</p>")
    expect(view).toContain("ardo-header")
    expect(view).toContain("MIT")
  })

  it("uses an explicit outlet inside a fragment to position the page once", () => {
    const view = renderRoot(
      <ArdoRoot config={config}>
        <>
          <p>Before</p>
          <ArdoOutlet />
          <p>After</p>
        </>
        <ArdoOutlet />
      </ArdoRoot>
    )

    expect(view).toContain("<p>Before</p><article>Guide article</article><p>After</p>")
    expect(view.match(/Guide article/gu)).toHaveLength(1)
  })

  it("puts the content prop in the explicit outlet's place", () => {
    const view = renderRoot(
      <ArdoRoot config={config} content={<article>Replacement</article>}>
        <p>Before</p>
        <ArdoOutlet />
        <p>After</p>
      </ArdoRoot>
    )

    expect(view).toContain("<p>Before</p><article>Replacement</article><p>After</p>")
    expect(view).not.toContain("Guide article")
  })

  it("keeps extra children when the content prop empties the implicit outlet", () => {
    const view = renderRoot(
      <ArdoRoot config={config} content={null}>
        <p>Cookie notice</p>
      </ArdoRoot>
    )

    expect(view).toContain("<p>Cookie notice</p>")
    expect(view).not.toContain("Guide article")
  })
})

describe("ArdoRoot chrome props", () => {
  it("renders custom header and footer components without replacing the page content", () => {
    const view = renderRoot(
      <ArdoRoot
        config={config}
        header={<header className="acme-header">Acme</header>}
        footer={<footer className="acme-footer">Acme footer</footer>}
      >
        <p>Content</p>
      </ArdoRoot>
    )

    expect(view).toContain("acme-header")
    expect(view).toContain("acme-footer")
    expect(view).toContain("Content")
    expect(view).not.toContain("ardo-header")
    expect(view).not.toContain("ardo-footer")
  })

  it("leaves out header and footer when they are set to false", () => {
    const view = renderRoot(
      <ArdoRoot config={config} header={false} footer={false}>
        <p>Content</p>
      </ArdoRoot>
    )

    expect(view).toContain("Content")
    expect(view).not.toContain("ardo-header")
    expect(view).not.toContain("ardo-footer")
  })

  it("renders a generated sidebar by default and none when sidebar is false", () => {
    const withSidebar = renderRoot(
      <ArdoRoot config={config}>
        <p>Content</p>
      </ArdoRoot>
    )
    const withoutSidebar = renderRoot(
      <ArdoRoot config={config} sidebar={false}>
        <p>Content</p>
      </ArdoRoot>
    )

    expect(withSidebar).toContain("ardo-sidebar")
    expect(withoutSidebar).not.toContain("ardo-sidebar")
  })

  it("warns in development when the sidebar is not an ArdoSidebar element", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(vi.fn())
    try {
      renderRoot(<ArdoRoot config={config} sidebar={<DocsSidebar />} />)
      renderRoot(<ArdoRoot config={config} sidebar={<DocsSidebar />} />)
      renderRoot(
        <ArdoRoot config={config}>
          <ArdoSidebar>
            <ArdoSidebarLink to="/guide">Guide</ArdoSidebarLink>
          </ArdoSidebar>
        </ArdoRoot>
      )

      expect(warn).toHaveBeenCalledOnce()
      expect(warn.mock.calls[0]?.[0]).toContain("ArdoRoot's sidebar is <DocsSidebar>")
      expect(warn.mock.calls[0]?.[0]).toContain("prev/next links and breadcrumbs stay empty")
    } finally {
      warn.mockRestore()
    }
  })

  it("warns in development when a child looks like a sidebar but isn't ArdoSidebar", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(vi.fn())
    try {
      renderRoot(
        <ArdoRoot config={config}>
          <MySidebar />
          <Banner />
          <div>Content</div>
        </ArdoRoot>
      )

      expect(warn).toHaveBeenCalledOnce()
      expect(warn.mock.calls[0]?.[0]).toContain("<MySidebar> is a child of ArdoRoot")
    } finally {
      warn.mockRestore()
    }
  })

  it("does not warn in production builds", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(vi.fn())
    vi.stubEnv("DEV", false)
    try {
      renderRoot(<ArdoRoot config={config} sidebar={<ProductionSidebar />} />)

      expect(warn).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllEnvs()
      warn.mockRestore()
    }
  })

  it("reads the site config from Ardo's app when the prop is left out", () => {
    const view = renderToStaticMarkup(
      <ArdoPageProvider path="/guide">
        <ArdoConfigProvider config={{ title: "Context docs" }}>
          <ArdoRoot>
            <p>Content</p>
          </ArdoRoot>
        </ArdoConfigProvider>
      </ArdoPageProvider>
    )

    expect(view).toContain("Content")
    expect(view).toContain("Context docs")
  })

  it("explains a missing site config", () => {
    expect(() =>
      renderRoot(
        <ArdoRoot>
          <p>Content</p>
        </ArdoRoot>
      )
    ).toThrow("ArdoRoot has no site config")
  })
})

describe("the home page layout", () => {
  it.each([
    { handle: undefined, frontmatter: undefined, hasSidebar: false },
    { handle: { layout: "default" }, frontmatter: undefined, hasSidebar: true },
    { handle: undefined, frontmatter: { layout: "default" }, hasSidebar: true },
    { handle: { layout: "bare" }, frontmatter: { layout: "default" }, hasSidebar: false },
    { handle: { layout: "default" }, frontmatter: { layout: "bare" }, hasSidebar: true },
  ])(
    "honors the chosen layout, with sidebar visibility $hasSidebar",
    ({ handle, frontmatter, hasSidebar }) => {
      const html = renderToStaticMarkup(
        <ArdoPageProvider
          path="/"
          handle={handle}
          frontmatter={frontmatter}
          component={GuideArticle}
        >
          <ArdoRoot config={config} sidebar={<DocsSidebar />} />
        </ArdoPageProvider>
      )

      expect(html.includes("ardo-sidebar")).toBe(hasSidebar)
      expect(html).toContain("<article>Guide article</article>")
    }
  )

  it.each([
    { path: "/intro", items: "Intro, Guide" },
    { path: "/", items: "" },
    { path: "/missing", items: "" },
  ])(
    "gives a bare page at $path only the authored sidebar links it is listed in",
    ({ path, items }) => {
      const html = renderToStaticMarkup(
        <ArdoPageProvider path={path} handle={{ layout: "bare" }} component={SidebarItemsProbe}>
          <ArdoRoot
            config={config}
            sidebar={
              <ArdoSidebar>
                <ArdoSidebarSection id="guide" label="Guide" to="/guide">
                  <ArdoSidebarLink to="/intro">Intro</ArdoSidebarLink>
                  <ArdoSidebarLink to="/guide">Guide</ArdoSidebarLink>
                </ArdoSidebarSection>
              </ArdoSidebar>
            }
          />
        </ArdoPageProvider>
      )

      expect(html).not.toContain("ardo-sidebar")
      expect(html).toContain(`<p>Sidebar: ${items}</p>`)
    }
  )
})
