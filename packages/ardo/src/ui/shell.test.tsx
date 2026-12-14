import type { ReactNode, RefObject } from "react"

import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { ArdoProvider } from "../runtime/hooks"
import { ArdoPageProvider } from "../runtime/page"
import { ArdoRoot } from "./ArdoRoot"
import { ArdoFooter } from "./Footer"
import * as footerStyles from "./Footer.css"
import { ArdoHeader } from "./Header"
import * as headerStyles from "./Header.css"
import * as layoutStyles from "./Layout.css"
import { MobileSlidePanel } from "./MobileSlidePanel"
import { ArdoNav, ArdoNavLink } from "./Nav"
import { ArdoSidebar, ArdoSidebarLink, ArdoSidebarSection } from "./Sidebar"

vi.mock("virtual:ardo/search-index", () => ({ default: [] }))

const config = { title: "Docs" }
const triggerRef: RefObject<HTMLButtonElement | null> = { current: null }
const closeMobilePanel = vi.fn<() => void>()

function renderShell(children: ReactNode): string {
  return renderToStaticMarkup(
    <ArdoPageProvider>
      <ArdoProvider config={config} sidebar={[]}>
        {children}
      </ArdoProvider>
    </ArdoPageProvider>
  )
}

function renderRootRoute(element: ReactNode, handle?: unknown, initialPath = "/"): string {
  return renderToStaticMarkup(
    <ArdoPageProvider handle={handle} path={initialPath}>
      {element}
    </ArdoPageProvider>
  )
}

describe("UI shell landmarks", () => {
  it("uses a viewport shell by default and keeps a centered shell as an explicit option", () => {
    expect(renderRootRoute(<ArdoRoot config={config} />, undefined, "/guide")).toContain(
      'data-ardo-frame="viewport"'
    )
    expect(
      renderRootRoute(<ArdoRoot config={config} fullWidth={false} />, undefined, "/guide")
    ).toContain('data-ardo-frame="page"')
  })
  it("lets a route override the site's full-width frame in either direction", () => {
    const root = (
      <ArdoRoot config={config} fullWidth>
        <p>Content</p>
      </ArdoRoot>
    )
    expect(renderRootRoute(root, undefined, "/guide")).toContain('data-ardo-frame="viewport"')
    expect(renderRootRoute(root, { fullWidth: false }, "/guide")).toContain(
      'data-ardo-frame="page"'
    )
    expect(
      renderRootRoute(<ArdoRoot config={config} fullWidth={false} />, { fullWidth: true }, "/guide")
    ).toContain('data-ardo-frame="viewport"')
    expect(renderRootRoute(root, { fullWidth: "false" }, "/guide")).toContain(
      'data-ardo-frame="viewport"'
    )
  })

  it("keeps header and mobile panel home links in the active locale", () => {
    const localizedConfig = {
      ...config,
      i18n: { defaultLocale: "en", locales: [{ id: "en" }, { id: "de" }] },
    }
    const view = renderToStaticMarkup(
      <ArdoPageProvider path="/de/guide/start" base="/v6/">
        <ArdoProvider config={localizedConfig} sidebar={[]}>
          <ArdoHeader />
          <MobileSlidePanel title="Docs" triggerRef={triggerRef} onClose={closeMobilePanel}>
            <span>Panel</span>
          </MobileSlidePanel>
        </ArdoProvider>
      </ArdoPageProvider>
    )
    expect(view.match(/href="\/v6\/de\/"/gu)).toHaveLength(2)
    expect(view).not.toContain('href="/v6/"')
  })

  it("keeps stable hook classes on default landmarks", () => {
    const view = renderShell(
      <>
        <ArdoHeader />
        <ArdoNav>
          <ArdoNavLink to="/guide">Guide</ArdoNavLink>
        </ArdoNav>
        <ArdoSidebar>
          <ArdoSidebarLink to="/guide">Guide</ArdoSidebarLink>
        </ArdoSidebar>
        <MobileSlidePanel title="Docs" triggerRef={triggerRef} onClose={closeMobilePanel}>
          <span>Panel</span>
        </MobileSlidePanel>
        <ArdoFooter />
      </>
    )

    expect(view).toContain("ardo-header")
    expect(view).toContain("ardo-nav")
    expect(view).toContain("ardo-sidebar")
    expect(view).toContain("ardo-mobile-panel")
    expect(view).toContain("ardo-footer")
  })

  it("retains the layout, header, and footer styles when adding site classes", () => {
    const view = renderRootRoute(
      <ArdoRoot config={config} className="site-shell">
        <ArdoHeader className="site-header" />
        <ArdoFooter className="site-footer" />
      </ArdoRoot>,
      { layout: "bare" }
    )

    expect(view).toContain(`${layoutStyles.layout} ${layoutStyles.home} site-shell`)
    expect(view).toContain(`${headerStyles.header} site-header`)
    expect(view).toContain(`${footerStyles.footer} site-footer`)
  })

  it("warns about an empty standalone sidebar only in development", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(vi.fn())
    try {
      vi.stubEnv("DEV", false)
      renderShell(<ArdoSidebar />)
      expect(warn).not.toHaveBeenCalled()

      vi.stubEnv("DEV", true)
      renderRootRoute(<ArdoRoot config={config} sidebar={<ArdoSidebar />} />)
      expect(warn).not.toHaveBeenCalled()

      renderShell(<ArdoSidebar />)
      renderShell(<ArdoSidebar />)
      expect(warn).toHaveBeenCalledExactlyOnceWith(
        expect.stringContaining("<ArdoSidebar /> is empty outside <ArdoRoot>")
      )
    } finally {
      vi.unstubAllEnvs()
      warn.mockRestore()
    }
  })

  it("renders the mobile menu trigger when only nav is provided", () => {
    const view = renderShell(
      <ArdoHeader>
        <ArdoNav>
          <ArdoNavLink to="/guide">Guide</ArdoNavLink>
        </ArdoNav>
      </ArdoHeader>
    )

    expect(view).toContain('aria-label="Toggle menu"')
    expect(view).toContain('aria-expanded="false"')
  })

  it("extracts JSX chrome children around route content", () => {
    const view = renderRootRoute(
      <ArdoRoot config={config}>
        <ArdoHeader search={false} />
        <ArdoSidebar>
          <ArdoSidebarSection id="guide" label="Guide" to="/guide">
            <ArdoSidebarLink to="/guide">Guide</ArdoSidebarLink>
          </ArdoSidebarSection>
        </ArdoSidebar>
        <ArdoFooter message="Docs footer" />
        <p>Content</p>
      </ArdoRoot>,
      undefined,
      "/guide"
    )

    expect(view).toContain("Content")
    expect(view).toContain("ardo-header")
    expect(view).toContain("ardo-sidebar")
    expect(view).toContain("Docs footer")
  })

  it("suppresses route chrome from the route handle", () => {
    const view = renderRootRoute(
      <ArdoRoot config={config}>
        <p>Landing</p>
      </ArdoRoot>,
      { chrome: false, layout: "bare" }
    )

    expect(view).toContain("Landing")
    expect(view).not.toContain("ardo-header")
    expect(view).not.toContain("ardo-footer")
    expect(view).not.toContain('href="#main-content"')
    expect(view).not.toContain(layoutStyles.withHeader)
    expect(view).toContain('<main id="main-content"')
  })

  it("keeps the skip link and fixed-header spacing for bare routes with built-in chrome", () => {
    const view = renderRootRoute(
      <ArdoRoot config={config}>
        <p>Landing</p>
      </ArdoRoot>,
      { layout: "bare" }
    )
    expect(view).toContain("ardo-header")
    expect(view).toContain(layoutStyles.withHeader)
    expect(view).toContain('href="#main-content"')
    expect(view).toContain('<main id="main-content"')
  })

  it("shows a centered search field on docs routes", () => {
    const view = renderRootRoute(
      <ArdoRoot config={config}>
        <p>Guide</p>
      </ArdoRoot>,
      undefined,
      "/guide"
    )
    expect(view).toContain('role="combobox"')
    expect(view).toContain(headerStyles.headerContainer)
    expect(view).toContain('data-ardo-frame="viewport"')
  })

  it("collapses search to an icon and uses the viewport shell on bare routes", () => {
    const view = renderRootRoute(
      <ArdoRoot config={config}>
        <p>Landing</p>
      </ArdoRoot>,
      { layout: "bare" },
      "/landing"
    )
    expect(view).not.toContain('role="combobox"')
    expect(view).toContain('aria-label="Search"')
    expect(view).toContain('aria-keyshortcuts="Meta+K Control+K"')
    expect(view).toContain(headerStyles.headerContainer)
    expect(view).toContain('data-ardo-frame="viewport"')
  })

  it("renders the theme and gives the header the logo", () => {
    const view = renderRootRoute(
      <ArdoRoot
        config={{ title: "Docs" }}
        theme={{ color: "blue", accent: "teal", neutral: "slate" }}
        logo="/assets/logo-a1b2.svg"
      >
        <p>Content</p>
      </ArdoRoot>
    )

    expect(view).toContain("data-ardo-theme")
    expect(view).toContain(
      ":root{--ardo-hue-brand:240;--ardo-hue-accent:170;--ardo-hue-neutral:255;"
    )
    expect(view).toContain('<img src="/assets/logo-a1b2.svg" alt=""')
    expect(view).toContain('aria-label="Docs" href="/"')
  })

  it("renders no theme style without a theme", () => {
    const view = renderRootRoute(
      <ArdoRoot config={{ title: "Docs" }}>
        <p>Content</p>
      </ArdoRoot>
    )

    expect(view).not.toContain("data-ardo-theme")
  })
})
