// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { prefetchVisibleNavigation } from "./navigation-prefetch"

class FakeIntersectionObserver {
  static latest: FakeIntersectionObserver | undefined
  readonly observed = new Set<Element>()

  constructor(private readonly callback: IntersectionObserverCallback) {
    FakeIntersectionObserver.latest = this
  }

  observe(target: Element): void {
    this.observed.add(target)
  }

  unobserve(target: Element): void {
    this.observed.delete(target)
  }

  disconnect(): void {
    this.observed.clear()
  }

  /** Reports every observed link as visible, like scrolling them all into view. */
  showAll(): void {
    const entries = [...this.observed].map(
      (target) => ({ target, isIntersecting: true }) as unknown as IntersectionObserverEntry
    )
    this.callback(entries, this as unknown as IntersectionObserver)
  }
}

let visibility: DocumentVisibilityState

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver)
  visibility = "visible"
  vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility)
  history.replaceState(null, "", "/docs/guide/current")
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  document.head.replaceChildren()
  document.body.replaceChildren()
})

function renderSidebar(hrefs: readonly string[], attributes = ""): void {
  const links = hrefs.map((href) => `<a href="${href}" ${attributes}>${href}</a>`).join("")
  document.body.insertAdjacentHTML("beforeend", `<nav class="ardo-sidebar-nav">${links}</nav>`)
}

function prefetchedBatches(): string[][] {
  return [...document.head.querySelectorAll('script[type="speculationrules"]')].map(
    (script) =>
      (JSON.parse(script.textContent ?? "") as { prefetch: Array<{ urls: string[] }> }).prefetch[0]
        .urls
  )
}

describe("prefetchVisibleNavigation", () => {
  it("prefetches visible navigation targets in small, delayed batches", () => {
    renderSidebar(["/docs/guide/a", "/docs/guide/b", "/docs/guide/c"])
    prefetchVisibleNavigation("/docs/")
    FakeIntersectionObserver.latest!.showAll()

    expect(prefetchedBatches()).toStrictEqual([])
    vi.advanceTimersByTime(750)
    expect(prefetchedBatches()).toStrictEqual([["/docs/guide/a", "/docs/guide/b"]])
    vi.advanceTimersByTime(750)
    expect(prefetchedBatches()).toStrictEqual([
      ["/docs/guide/a", "/docs/guide/b"],
      ["/docs/guide/c"],
    ])
  })

  it("skips the current page, other origins, files, queries, and links outside the base", () => {
    renderSidebar([
      "/docs/guide/current",
      "https://example.com/docs/guide/other",
      "/docs/guide/file.pdf",
      "/docs/guide/search?q=ardo",
      "/blog/post",
      "/docs/guide/kept",
    ])
    renderSidebar(["/docs/guide/download"], "download")
    renderSidebar(["/docs/guide/opted-out"], "data-ardo-no-speculation")
    prefetchVisibleNavigation("/docs/")
    FakeIntersectionObserver.latest!.showAll()
    vi.advanceTimersByTime(5000)

    expect(prefetchedBatches()).toStrictEqual([["/docs/guide/kept"]])
  })

  it("ignores links outside the navigation areas and observes menu links mounted later", async () => {
    document.body.insertAdjacentHTML("beforeend", '<main><a href="/docs/guide/body">x</a></main>')
    prefetchVisibleNavigation("/docs/")
    const observer = FakeIntersectionObserver.latest!
    expect(observer.observed.size).toBe(0)

    document.body.insertAdjacentHTML(
      "beforeend",
      '<div class="ardo-mobile-panel"><nav class="ardo-nav"><a href="/docs/guide/menu">Menu</a></nav></div>'
    )
    await vi.waitFor(() => {
      expect([...observer.observed].map((link) => link.getAttribute("href"))).toStrictEqual([
        "/docs/guide/menu",
      ])
    })
  })

  it("forgets links when their menu unmounts", async () => {
    prefetchVisibleNavigation("/docs/")
    const observer = FakeIntersectionObserver.latest!
    renderSidebar(["/docs/guide/menu"])
    await vi.waitFor(() => expect(observer.observed.size).toBe(1))
    observer.showAll()
    document.body.replaceChildren()

    await vi.waitFor(() => expect(observer.observed.size).toBe(0))
    vi.advanceTimersByTime(5000)
    expect(prefetchedBatches()).toStrictEqual([])
  })

  it("waits while the page is hidden and resumes when it becomes visible", () => {
    renderSidebar(["/docs/guide/a"])
    visibility = "hidden"
    prefetchVisibleNavigation("/docs/")
    FakeIntersectionObserver.latest!.showAll()
    vi.advanceTimersByTime(5000)
    expect(prefetchedBatches()).toStrictEqual([])

    visibility = "visible"
    document.dispatchEvent(new Event("visibilitychange"))
    vi.advanceTimersByTime(750)
    expect(prefetchedBatches()).toStrictEqual([["/docs/guide/a"]])
  })

  it("keeps only the most recent rule batches", () => {
    renderSidebar(Array.from({ length: 42 }, (_, index) => `/docs/guide/page-${index}`))
    prefetchVisibleNavigation("/docs/")
    FakeIntersectionObserver.latest!.showAll()
    vi.advanceTimersByTime(750 * 21)

    const batches = prefetchedBatches()
    expect(batches).toHaveLength(20)
    expect(batches[0]).toStrictEqual(["/docs/guide/page-2", "/docs/guide/page-3"])
    expect(batches.at(-1)).toStrictEqual(["/docs/guide/page-40", "/docs/guide/page-41"])
  })
})
