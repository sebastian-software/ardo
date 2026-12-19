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
import { ARDO_MAIN_ELEMENT_ID } from "./layout-ids"
import { getMainScroller } from "./main-scroll"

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

function layoutWith(props: { bare?: boolean; scrollMode?: "viewport" | "document" }) {
  return (
    <ArdoPageProvider>
      <ArdoLayout backToTop={<ArdoBackToTop />} {...props}>
        <h1>Guide</h1>
      </ArdoLayout>
    </ArdoPageProvider>
  )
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

  it("follows the scroller around main when the viewport shell scrolls it", () => {
    const button = renderLayout()
    const scroller = getMainScroller()!
    scroller.style.overflowY = "auto"
    setMetrics(scroller)

    scrollElement(scroller, 2000)

    expect(button.dataset.visible).toBe("true")
  })

  it("ignores the shell's scroller while the document scrolls instead", () => {
    const button = renderLayout()
    // Phones and scrollMode="document" leave the scroller's overflow visible.
    const scroller = getMainScroller()!
    setMetrics(scroller)

    scrollElement(scroller, 2000)
    expect(button.dataset.visible).toBe("false")

    scrollElement(document.documentElement, 2000)
    expect(button.dataset.visible).toBe("true")
  })

  it("measures again when the layout swaps its scroller without a scroll event", () => {
    const { rerender } = render(layoutWith({}))
    const button = screen.getByRole("button", { name: "Back to top", hidden: true })
    const scroller = getMainScroller()!
    scroller.style.overflowY = "auto"
    setMetrics(scroller)
    scrollElement(scroller, 2000)
    expect(button.dataset.visible).toBe("true")

    // A bare page has no shell scroller, and the document is still at the top.
    rerender(layoutWith({ bare: true }))
    expect(getMainScroller()).toBeNull()
    expect(button.dataset.visible).toBe("false")

    rerender(layoutWith({}))
    const nextScroller = getMainScroller()!
    nextScroller.style.overflowY = "auto"
    setMetrics(nextScroller)
    scrollElement(nextScroller, 2000)
    expect(button.dataset.visible).toBe("true")

    // Document scrolling leaves the scroller's overflow visible; the stylesheet does that in a browser.
    nextScroller.style.overflowY = "visible"
    rerender(layoutWith({ scrollMode: "document" }))
    expect(button.dataset.visible).toBe("false")
  })

  it("scrolls the shell smoothly to the top and focuses the skip-link target", () => {
    const button = renderLayout()
    const scroller = getMainScroller()!
    scroller.style.overflowY = "auto"
    setMetrics(scroller)
    const scrollTo = vi.fn()
    scroller.scrollTo = scrollTo as HTMLElement["scrollTo"]
    const windowScrollTo = vi.fn()
    vi.stubGlobal("scrollTo", windowScrollTo)
    scrollElement(scroller, 2000)

    fireEvent.click(button)

    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "smooth" })
    expect(windowScrollTo).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(document.getElementById(ARDO_MAIN_ELEMENT_ID))
    expect(document.activeElement?.tagName).toBe("MAIN")
  })

  it("jumps instantly in the document when the reader prefers reduced motion", () => {
    setReducedMotion(true)
    const windowScrollTo = vi.fn()
    vi.stubGlobal("scrollTo", windowScrollTo)
    const button = renderLayout()
    scrollElement(document.documentElement, 2000)

    fireEvent.click(button)

    expect(windowScrollTo).toHaveBeenCalledWith({ top: 0, behavior: "instant" })
    expect(document.activeElement?.id).toBe(ARDO_MAIN_ELEMENT_ID)
  })

  it("focuses the first heading when the page has no main target", () => {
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
  it("renders one hidden button after the content and footer by default", () => {
    const html = renderRoot(<ArdoRoot config={rootConfig} />)

    expect(countButtons(html)).toBe(1)
    const page = new DOMParser().parseFromString(html, "text/html")
    const frame = page.querySelector("[data-ardo-frame]")!
    const button = page.querySelector(".ardo-back-to-top")!
    const main = page.getElementById(ARDO_MAIN_ELEMENT_ID)!
    // Outside the scroller and its landmarks, as the frame's last child, so the page rail makes
    // room for it and it follows main and the footer.
    expect(main.tagName).toBe("MAIN")
    expect(frame.lastElementChild).toBe(button)
    expect(main.closest(".ardo-main-scroll")?.lastElementChild?.tagName).toBe("FOOTER")
    expect(button.closest(".ardo-main-scroll, main, footer")).toBeNull()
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
