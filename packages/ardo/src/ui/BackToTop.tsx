import { useEffect, useState } from "react"

import { useArdoLabels } from "../runtime/hooks"
import { defaultBackToTop } from "./labels"
import * as styles from "./BackToTop.css"
import { ChromeIcon } from "./chrome-icons"
import { joinClassNames } from "./classnames"
import { useArdoLayoutScrollMode, useArdoLayoutVariant } from "./layout-context"
import { ARDO_MAIN_ELEMENT_ID } from "./layout-ids"
import { getActiveMainScroller } from "./main-scroll"

export type ArdoBackToTopProps = {
  /** Accessible name of the button; defaults to the configured `layout.backToTop` label. */
  label?: string
  /**
   * ID of the element that receives focus after the scroll. Defaults to `ardo_main`, the `<main>`
   * element and skip link's target; without that element, focus moves to the page's first `h1`.
   */
  focusTarget?: string
  /** Additional button classes. */
  className?: string
}

/**
 * A floating button that returns to the top of the page. It appears once the reader has scrolled
 * more than one viewport height, scrolls smoothly unless the reader prefers reduced motion, and
 * then moves focus to the start of the content. `ArdoRoot` renders it; `backToTop={false}` on
 * `ArdoRoot` leaves it out.
 */
export function ArdoBackToTop({
  label,
  focusTarget = ARDO_MAIN_ELEMENT_ID,
  className,
}: ArdoBackToTopProps) {
  const labels = useArdoLabels()
  const visible = useScrolledPastViewport()
  const name = label ?? labels.layout.backToTop ?? defaultBackToTop

  return (
    <button
      type="button"
      className={joinClassNames("ardo-back-to-top", styles.backToTop, className)}
      data-visible={visible}
      aria-label={name}
      title={name}
      onClick={() => scrollToTop(focusTarget)}
    >
      <ChromeIcon name="previous-next" size={16} className={styles.icon} />
    </button>
  )
}

/**
 * The element that scrolls the page: the viewport shell's scroller around `<main>` and the footer
 * on wide viewports, otherwise the document.
 */
function getPageScroller(): Element {
  return getActiveMainScroller() ?? document.scrollingElement ?? document.documentElement
}

/** Whether the page has scrolled further than one height of its scroller. */
function useScrolledPastViewport(): boolean {
  const [scrolled, setScrolled] = useState(false)
  // A layout change can swap the scroller without a scroll or resize event, so measure again then.
  const layout = `${useArdoLayoutVariant()}:${useArdoLayoutScrollMode()}`
  useEffect(() => {
    let frame = 0
    const update = () => {
      frame = 0
      const scroller = getPageScroller()
      setScrolled(scroller.scrollTop > scroller.clientHeight)
    }
    const schedule = () => {
      if (frame === 0) frame = requestAnimationFrame(update)
    }
    update()
    // Scroll events do not bubble; a capturing listener sees the shell's and the document's.
    addEventListener("scroll", schedule, { capture: true, passive: true })
    addEventListener("resize", schedule, { passive: true })
    return () => {
      removeEventListener("scroll", schedule, { capture: true })
      removeEventListener("resize", schedule)
      if (frame !== 0) cancelAnimationFrame(frame)
    }
  }, [layout])
  return scrolled
}

function prefersReducedMotion(): boolean {
  return (
    typeof globalThis.matchMedia === "function" &&
    globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches
  )
}

function resolveFocusTarget(id: string): HTMLElement | null {
  const target = document.getElementById(id) ?? document.querySelector<HTMLElement>("h1")
  if (target == null) return null
  // Headings are not focusable on their own; -1 makes them a focus target without a tab stop.
  if (target.tabIndex < 0 && !target.hasAttribute("tabindex")) target.tabIndex = -1
  return target
}

function scrollToTop(focusTarget: string) {
  const scroller = getPageScroller()
  const behavior: ScrollBehavior = prefersReducedMotion() ? "instant" : "smooth"
  // The button hides at the top, so focus moves to the content instead of getting lost with it.
  resolveFocusTarget(focusTarget)?.focus({ preventScroll: true })
  if (scroller === document.scrollingElement || scroller === document.documentElement) {
    globalThis.scrollTo({ top: 0, behavior })
  } else {
    scroller.scrollTo({ top: 0, behavior })
  }
}
