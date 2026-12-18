/**
 * Scrolls `scroller` so the active `link` sits in its upper third. A fully visible link stays
 * where it is unless `alignIfVisible` is set.
 */
export function alignSidebarLink(scroller: Element, link: Element, alignIfVisible = false): void {
  const box = scroller.getBoundingClientRect()
  const { top, bottom } = link.getBoundingClientRect()
  if (alignIfVisible || top < box.top || bottom > box.bottom) {
    scroller.scrollTop = Math.max(0, scroller.scrollTop + top - box.top - box.height / 3)
  }
}

/**
 * Inline script placed right after the sidebar's markup. Every page is a full document load, so it
 * brings the active link into view as soon as the sidebar is parsed, before the first paint, with
 * the same placement as `alignSidebarLink`, and marks the nav `data-aligned` so the client
 * fallback leaves the reader's scrolling alone. It reads nothing page-specific, so a CSP hash for
 * it stays valid on every page.
 */
export const SIDEBAR_SCROLL_SCRIPT = `(() => {
  try {
    const nav = document.currentScript?.previousElementSibling?.querySelector(".ardo-sidebar-nav");
    const link = nav?.querySelector("a[aria-current=page]");
    if (link == null || nav.clientHeight === 0) return;
    nav.setAttribute("data-aligned", "");
    const box = nav.getBoundingClientRect();
    const { top, bottom } = link.getBoundingClientRect();
    if (top < box.top || bottom > box.bottom) {
      nav.scrollTop = Math.max(0, nav.scrollTop + top - box.top - box.height / 3);
    }
  } catch {
  }
})();`
