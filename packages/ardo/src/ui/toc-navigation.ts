import { getMainScroller } from "./main-scroll"

export function getTocScrollBehavior(isReducedMotion: boolean): ScrollBehavior {
  return isReducedMotion ? "auto" : "smooth"
}

function hasReducedMotionPreference(): boolean {
  if (typeof globalThis.matchMedia !== "function") return false
  return globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches
}

export function resolveTocScrollRegion() {
  const scroller = getMainScroller()
  // Compact layouts and hosts using document scrolling have no inner scroll root.
  const overflow = scroller == null ? "" : getComputedStyle(scroller).overflowY
  const root = overflow === "auto" || overflow === "scroll" ? scroller : null
  const height = root?.clientHeight ?? 0
  return { root, height: height > 0 ? height : globalThis.innerHeight }
}

/** The last heading, in document order, whose top has scrolled above `line`. */
export function findPassedHeadingId(headings: HTMLElement[], line: number): string | undefined {
  let passed: string | undefined
  for (const heading of headings) {
    if (heading.getBoundingClientRect().top <= line) passed = heading.id
  }
  return passed
}

/** Reveal the active link by scrolling only the rail. */
export function revealActiveTocLink(toc: HTMLElement) {
  const rail = toc.closest<HTMLElement>(".ardo-page-rail")
  const active = toc.querySelector('a[aria-current="location"]')
  if (rail == null || rail.clientHeight === 0 || active == null) return

  const linkBounds = active.getBoundingClientRect()
  const top = rail.getBoundingClientRect().top + rail.clientTop
  const bottom = top + rail.clientHeight
  // Scroll offsets round to whole pixels on some platforms. Leave room for
  // fractional line heights and the focus outline at either edge.
  const inset = 4
  const delta =
    linkBounds.top < top
      ? Math.floor(linkBounds.top - top) - inset
      : linkBounds.bottom > bottom
        ? Math.ceil(linkBounds.bottom - bottom) + inset
        : 0
  if (delta !== 0) {
    rail.scrollBy({ top: delta, behavior: hasReducedMotionPreference() ? "instant" : "smooth" })
  }
}

export function scrollToHeading(id: string) {
  const element = document.getElementById(id)
  const container = resolveTocScrollRegion().root ?? document
  if (element == null) return container

  focusHeading(element)
  element.scrollIntoView({
    behavior: getTocScrollBehavior(hasReducedMotionPreference()),
    block: "start",
  })
  globalThis.history.pushState(null, "", `#${id}`)
  return container
}

function focusHeading(element: HTMLElement) {
  const hadTabIndex = element.hasAttribute("tabindex")
  if (!hadTabIndex) {
    element.setAttribute("tabindex", "-1")
    element.addEventListener("blur", () => element.removeAttribute("tabindex"), { once: true })
  }
  // Let the explicit scroll below own the motion; focusing must not jump first.
  element.focus({ preventScroll: true })
}
