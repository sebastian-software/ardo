import { createVar, style } from "@vanilla-extract/css"

import { vars } from "./theme/contract.css"

const size = "2.75rem"
const offset = vars.space.lg

/**
 * Space the button takes at the bottom of the viewport. The page rail subtracts it from its height
 * while the layout renders the button, so a long outline ends above it.
 */
export const backToTopClearance = createVar()
export const backToTopClearanceValue = `calc(${size} + ${offset})`

export const backToTop = style({
  position: "fixed",
  insetBlockEnd: `calc(${offset} + env(safe-area-inset-bottom))`,
  insetInlineEnd: `calc(${offset} + env(safe-area-inset-right))`,
  zIndex: 50,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  width: size,
  height: size,
  padding: 0,
  border: `1px solid ${vars.color.border}`,
  borderRadius: vars.radius.full,
  background: vars.color.bg,
  color: vars.color.textLight,
  boxShadow: vars.color.shadowMd,
  cursor: "pointer",
  transition: [
    `opacity ${vars.transition.base}`,
    `transform ${vars.transition.base}`,
    `visibility ${vars.transition.base}`,
    `color ${vars.transition.fast}`,
    `border-color ${vars.transition.fast}`,
  ].join(", "),
  selectors: {
    '[dir="rtl"] &': {
      insetInlineEnd: `calc(${offset} + env(safe-area-inset-left))`,
    },
    // Hidden near the top: out of the tab order and the accessibility tree, and not clickable.
    '&[data-visible="false"]': {
      opacity: 0,
      visibility: "hidden",
      pointerEvents: "none",
      transform: "translateY(0.5rem)",
    },
    "&:hover": {
      color: vars.color.accent,
      borderColor: vars.color.accent,
    },
    "&:focus-visible": { outline: `2px solid ${vars.color.focusRing}`, outlineOffset: "2px" },
  },
  "@media": {
    "(prefers-reduced-motion: reduce)": {
      transition: "none",
    },
  },
})

// The arrow of the previous/next icon, pointing up.
export const icon = style({
  transform: "rotate(-90deg)",
})
