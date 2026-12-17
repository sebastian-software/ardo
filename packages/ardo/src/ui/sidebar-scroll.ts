type VerticalBox = Pick<DOMRect, "top" | "bottom" | "height">

/**
 * Returns the nav scroll position that shows the active link in the upper third,
 * or `undefined` when the link is already fully visible and alignment is optional.
 */
export function getSidebarScrollTop(
  nav: VerticalBox,
  link: VerticalBox,
  { scrollTop, alignIfVisible = false }: { scrollTop: number; alignIfVisible?: boolean }
): number | undefined {
  if (!alignIfVisible && link.top >= nav.top && link.bottom <= nav.bottom) return undefined
  return Math.max(0, scrollTop + link.top - nav.top - nav.height / 3)
}

/**
 * Inline script placed right after the sidebar's markup. Every page is a full document load, so it
 * brings the active link into view as soon as the sidebar is parsed, before the first paint, with
 * the same placement as `getSidebarScrollTop`. It reads nothing page-specific, so a CSP hash for
 * it stays valid on every page.
 */
export const SIDEBAR_SCROLL_SCRIPT = `(() => {
  try {
    const nav = document.currentScript?.previousElementSibling?.querySelector(".ardo-sidebar-nav");
    const link = nav?.querySelector("a[aria-current=page]");
    if (link == null || nav.clientHeight === 0) return;
    const box = nav.getBoundingClientRect();
    const { top, bottom } = link.getBoundingClientRect();
    if (top < box.top || bottom > box.bottom) {
      nav.scrollTop = Math.max(0, nav.scrollTop + top - box.top - box.height / 3);
    }
  } catch {
  }
})();`
