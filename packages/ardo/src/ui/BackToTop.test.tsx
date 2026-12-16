// @vitest-environment jsdom

import { act, fireEvent, render, screen } from "@testing-library/react"
import type { ReactNode } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ArdoSiteConfigProvider } from "../runtime/hooks"
import { ArdoPageProvider } from "../runtime/page"
import { ArdoRoot } from "./ArdoRoot"
import { ArdoBackToTop } from "./BackToTop"
import { resolveArdoLabels } from "./labels"
import { ArdoLayout } from "./Layout"

vi.mock("virtual:ardo/search-index", () => ({ default: [] }))

const VIEWPORT = 800

function setMetrics(element: Element, { clientHeight = VIEWPORT, scrollHeight = 5000 } = {}) {
  Object.defineProperty(element, "clientHeight", { configurable: true, value: clientHeight })
  Object.defineProperty(element, "scrollHeight", { configurable: true, value: scrollHeight })
}

function scrollElement(element: Element, top: number) {
  act(() => {
    // jsdom keeps the document scrolled to 0, so stub the position the browser would report.
    Object.defineProperty(element, "scrollTop", { configurable: true, value: top })
    element.dispatchEvent(new Event("scroll"))
  })
}

function setReducedMotion(reduce: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({ matches: reduce && query.includes("reduce"), media: query }))
  )
}

function renderLayout(main: ReactNode = <h1>Guide</h1>) {
  render(
    <ArdoPageProvider>
      <ArdoLayout backToTop={<ArdoBackToTop />}>{main}</ArdoLayout>
    </ArdoPageProvider>
  )
  return screen.getByRole("button", { name: "Back to top", hidden: true })
}

beforeEach(() => {
  // Run scroll updates synchronously, so each assertion sees the settled state. The frame has
  // already run when the ID returns, so 0 leaves nothing pending.
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    callback(0)
    return 0
  })
  setReducedMotion(false)
  setMetrics(document.documentElement)
})

afterEach(() => {
  document.body.innerHTML = ""
  Reflect.deleteProperty(document.documentElement, "scrollTop")
  vi.unstubAllGlobals()
})

describe("ArdoBackToTop", () => {
  it("renders a labelled button that stays hidden at the top", () => {
    const button = renderLayout()

    expect(button.tagName).toBe("BUTTON")
    expect(button).toHaveProperty("type", "button")
    expect(button.dataset.visible).toBe("false")
  })

  it("appears after more than one viewport of document scrolling and hides again", () => {
    const button = renderLayout()

    scrollElement(document.documentElement, VIEWPORT)
    expect(button.dataset.visible).toBe("false")

    scrollElement(document.documentElement, VIEWPORT + 1)
    expect(button.dataset.visible).toBe("true")

    scrollElement(document.documentElement, 0)
    expect(button.dataset.visible).toBe("false")
  })

  it("follows main when the viewport shell scrolls it", () => {
    const button = renderLayout()
    const main = document.getElementById("main-content")!
    main.style.overflowY = "auto"
    setMetrics(main)

    scrollElement(main, 2000)

    expect(button.dataset.visible).toBe("true")
  })

  it("scrolls main smoothly to the top and focuses the skip-link target", () => {
    const button = renderLayout()
    const main = document.getElementById("main-content")!
    main.style.overflowY = "auto"
    setMetrics(main)
    const scrollTo = vi.fn()
    main.scrollTo = scrollTo as HTMLElement["scrollTo"]
    scrollElement(main, 2000)

    fireEvent.click(button)

    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "smooth" })
    expect(document.activeElement).toBe(main)
  })

  it("jumps instantly in the document when the reader prefers reduced motion", () => {
    setReducedMotion(true)
    const windowScrollTo = vi.fn()
    vi.stubGlobal("scrollTo", windowScrollTo)
    const button = renderLayout()
    scrollElement(document.documentElement, 2000)

    fireEvent.click(button)

    expect(windowScrollTo).toHaveBeenCalledWith({ top: 0, behavior: "instant" })
    expect(document.activeElement?.id).toBe("main-content")
  })

  it("focuses the first heading when the page has no main-content target", () => {
    vi.stubGlobal("scrollTo", vi.fn())
    render(
      <>
        <h1>Title</h1>
        <ArdoBackToTop />
      </>
    )

    fireEvent.click(screen.getByRole("button", { name: "Back to top", hidden: true }))

    const heading = screen.getByRole("heading", { name: "Title" })
    expect(document.activeElement).toBe(heading)
    expect(heading.getAttribute("tabindex")).toBe("-1")
  })

  it("uses the configured label and a custom name", () => {
    render(
      <ArdoSiteConfigProvider
        value={{ labels: resolveArdoLabels({ layout: { backToTop: "Nach oben" } }) }}
      >
        <ArdoBackToTop />
        <ArdoBackToTop label="Top" />
      </ArdoSiteConfigProvider>
    )

    expect(screen.getByRole("button", { name: "Nach oben", hidden: true })).toBeDefined()
    expect(screen.getByRole("button", { name: "Top", hidden: true })).toBeDefined()
  })

  it("falls back to the English name when complete labels predate backToTop", () => {
    const { backToTop: _omitted, ...layout } = resolveArdoLabels(undefined).layout
    render(
      <ArdoSiteConfigProvider value={{ labels: { ...resolveArdoLabels(undefined), layout } }}>
        <ArdoBackToTop />
      </ArdoSiteConfigProvider>
    )

    expect(screen.getByRole("button", { name: "Back to top", hidden: true })).toBeDefined()
  })
})

const rootConfig = { title: "Docs" }

function renderRoot(element: ReactNode, handle?: { chrome?: boolean }): string {
  return renderToStaticMarkup(
    <ArdoPageProvider path="/guide" handle={handle} component={() => <article>Guide</article>}>
      {element}
    </ArdoPageProvider>
  )
}

function countButtons(html: string): number {
  return html.match(/class="ardo-back-to-top /gu)?.length ?? 0
}

describe("ArdoRoot back-to-top slot", () => {
  it("renders one hidden button after the content by default", () => {
    const html = renderRoot(<ArdoRoot config={rootConfig} />)

    expect(countButtons(html)).toBe(1)
    expect(html).toMatch(/<\/main><\/div><button[^>]*class="ardo-back-to-top /u)
    expect(html).toContain('data-visible="false"')
    expect(html).toContain('aria-label="Back to top"')
  })

  it("leaves the button out with backToTop={false} or on chrome-less routes", () => {
    expect(countButtons(renderRoot(<ArdoRoot config={rootConfig} backToTop={false} />))).toBe(0)
    expect(countButtons(renderRoot(<ArdoRoot config={rootConfig} />, { chrome: false }))).toBe(0)
  })

  it("uses an ArdoBackToTop child in place of the default", () => {
    const html = renderRoot(
      <ArdoRoot config={rootConfig}>
        <ArdoBackToTop label="Top" />
      </ArdoRoot>
    )

    expect(countButtons(html)).toBe(1)
    expect(html).toContain('aria-label="Top"')
  })
})
