import { style } from "@vanilla-extract/css"

import { vars } from "./theme/contract.css"
import { frameResponsive, narrowFrame, wideFrame } from "./page-frame"

export const toc = style({
  width: "100%",
})

export const compactToc = style({
  marginBottom: vars.space.xl,
  borderTop: `1px solid ${vars.color.borderLight}`,
  borderBottom: `1px solid ${vars.color.borderLight}`,
  ...frameResponsive({
    [narrowFrame]: { display: "block" },
    [wideFrame]: { display: "none" },
  }),
})

export const compactSummary = style({
  padding: `${vars.space.md} 0`,
  cursor: "pointer",
  color: vars.color.text,
  fontWeight: 600,
  fontSize: vars.fontSize.sm,
  selectors: {
    "&:focus-visible": { outline: `2px solid ${vars.color.focusRing}`, outlineOffset: 4 },
  },
})

export const compactNav = style({ paddingBottom: vars.space.md })

export const tocTitle = style({
  fontSize: vars.fontSize.xs,
  fontWeight: 600,
  textTransform: "uppercase",
  letterSpacing: "0.08em",
  color: vars.color.textLighter,
  marginBottom: vars.space.sm,
})

export const tocList = style({
  margin: 0,
  padding: 0,
  listStyle: "none",
})

export const tocLink = style({
  display: "block",
  paddingBlock: vars.space.xs,
  paddingInline: `${vars.space.sm} 0`,
  color: vars.color.textLighter,
  textDecoration: "none",
  fontSize: vars.fontSize.sm,
  lineHeight: 1.5,
  fontWeight: 400,
  borderInlineStart: "2px solid transparent",
  transition: `all ${vars.transition.fast}`,
  selectors: {
    "&:hover": {
      color: vars.color.text,
      borderInlineStartColor: vars.color.border,
    },
    "&.active": {
      color: vars.color.accent,
      borderInlineStartColor: vars.color.accent,
      fontWeight: 500,
    },
  },
})

export const tocLink3 = style({
  paddingInlineStart: "1.75rem",
})

export const tocLink4 = style({
  paddingInlineStart: "2.5rem",
})
