import { style } from "@vanilla-extract/css"

import { vars } from "./theme/contract.css"
import { compactFrame, frameResponsive } from "./page-frame"

export const breadcrumb = style({
  display: "none",
  alignItems: "center",
  flexWrap: "wrap",
  minWidth: 0,
  overflowWrap: "anywhere",
  gap: vars.space.sm,
  fontSize: vars.fontSize.sm,
  color: vars.color.textLighter,
  marginBottom: vars.space.md,
  ...frameResponsive({
    [compactFrame]: {
      display: "flex",
    },
  }),
})

export const breadcrumbSeparator = style({
  flexShrink: 0,
  display: "inline-flex",
  color: vars.color.textLighter,
  // The chevron points down; turn it toward the inline end.
  transform: "rotate(-90deg)",
  selectors: { '[dir="rtl"] &': { transform: "rotate(90deg)" } },
})

export const breadcrumbCurrent = style({
  color: vars.color.text,
  fontWeight: 500,
})
