import { globalStyle, style } from "@vanilla-extract/css"

import { vars } from "./theme/contract.css"
import { frameResponsive, narrowFrame, wideFrame } from "./page-frame"

export const toc = style({
  width: "100%",
})

const compactTocHeight = "2.75rem"
const compactTocTop = "var(--ardo-outline-top, 0px)"

export const compactToc = style({
  position: "sticky",
  top: compactTocTop,
  zIndex: 2,
  height: compactTocHeight,
  background: vars.color.bg,
  marginBottom: vars.space.xl,
  borderTop: `1px solid ${vars.color.borderLight}`,
  borderBottom: `1px solid ${vars.color.borderLight}`,
  ...frameResponsive({
    [narrowFrame]: { display: "block" },
    [wideFrame]: { display: "none" },
  }),
})

export const compactSummary = style({
  paddingInline: vars.space.sm,
  lineHeight: `calc(${compactTocHeight} - 2px)`,
  listStylePosition: "inside",
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis",
  cursor: "pointer",
  color: vars.color.text,
  fontWeight: 600,
  fontSize: vars.fontSize.sm,
  selectors: {
    "&:focus-visible": { outline: `2px solid ${vars.color.focusRing}`, outlineOffset: 4 },
  },
})

export const compactNav = style({
  position: "absolute",
  top: "100%",
  insetInline: 0,
  maxHeight: `min(60dvh, calc(100dvh - ${compactTocTop} - ${compactTocHeight}))`,
  overflowY: "auto",
  overscrollBehaviorY: "contain",
  background: vars.color.bg,
  border: `1px solid ${vars.color.borderLight}`,
  borderRadius: `0 0 ${vars.radius.base} ${vars.radius.base}`,
  boxShadow: vars.color.shadowMd,
  padding: vars.space.sm,
})

globalStyle(`${compactToc} ~ .ardo-content-body :is(h2, h3, h4, h5, h6)[id]`, {
  ...frameResponsive({
    [narrowFrame]: { scrollMarginTop: compactTocHeight },
  }),
})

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
