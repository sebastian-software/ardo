import type { StyleRule } from "@vanilla-extract/css"

import { vars } from "./theme/contract.css"

export const frameMaxWidth = "var(--ardo-frame-max-width)"
export const stickyHeaderHeight = `calc(${vars.layout.headerHeight} + env(safe-area-inset-top))`
export const pageFrameMaxWidth = `calc(${vars.layout.pageMaxWidth} + 2 * ${vars.space.lg})`

// Relative to the reader's root size, so larger text gets fewer columns sooner.
export const compactFrame = "(width < 64rem)"
export const narrowFrame = "(width < 80rem)"
export const wideFrame = "(width >= 80rem)"

/** Keep standalone components responsive, and adapt framed layouts to their own width. */
export function frameResponsive(
  rules: NonNullable<StyleRule["@media"]>
): Pick<StyleRule, "@media" | "@container"> {
  return {
    "@media": rules,
    "@container": Object.fromEntries(
      Object.entries(rules).map(([query, rule]) => [`ardo-page-frame ${query}`, rule])
    ),
  }
}
