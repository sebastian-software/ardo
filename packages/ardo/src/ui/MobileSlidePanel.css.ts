import { globalStyle, style } from "@vanilla-extract/css"

import { vars } from "./theme/contract.css"

export const mobilePanel = style({
  position: "fixed",
  insetBlock: 0,
  insetInlineStart: 0,
  insetInlineEnd: "auto",
  width: "min(22rem, 88vw)",
  height: "100%",
  maxWidth: "none",
  maxHeight: "none",
  margin: 0,
  border: "none",
  background: vars.color.bg,
  color: vars.color.text,
  overflowY: "auto",
  padding: `${vars.space.lg} ${vars.space.lg} ${vars.space.xl}`,
  borderInlineEnd: `1px solid ${vars.color.border}`,
  boxShadow: vars.color.shadowLg,
  "::backdrop": { background: "oklch(0 0 0 / 0.3)" },
  transform: "translateX(0)",
  transition: `transform ${vars.transition.slow}`,
  selectors: {
    // Closed, the drawer waits beyond the inline-start edge it slides in from.
    '&[data-open="false"]': {
      transform: "translateX(-100%)",
    },
    '[dir="rtl"] &[data-open="false"]': {
      transform: "translateX(100%)",
    },
  },
})

export const mobilePanelHeader = style({
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  marginBottom: vars.space.lg,
  "@media": {
    "(pointer: coarse)": { marginBottom: vars.space.sm },
  },
})

globalStyle(`${mobilePanelHeader} a`, {
  "@media": {
    "(pointer: coarse)": { minHeight: 40 },
  },
})

export const mobilePanelClose = style({
  minWidth: "44px",
  minHeight: "44px",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  background: "none",
  border: "none",
  cursor: "pointer",
  padding: vars.space.sm,
  borderRadius: vars.radius.base,
  color: vars.color.textLight,
  transition: `all ${vars.transition.fast}`,
  selectors: {
    "&:hover": {
      color: vars.color.text,
      background: vars.color.bgMute,
    },
  },
})

export const mobilePanelNav = style({})

globalStyle(`${mobilePanelNav} a[hidden]`, { display: "none" })

globalStyle(`${mobilePanelNav} a:not([hidden])`, {
  display: "block",
  padding: `${vars.space.sm} 0`,
  color: vars.color.textLight,
  textDecoration: "none",
  fontSize: vars.fontSize.sm,
  "@media": {
    "(pointer: coarse)": { display: "flex", alignItems: "center", minHeight: 40 },
  },
})

// Force sidebar visible inside the mobile panel (overrides sidebar's display:none at 1024px)
export const mobilePanelSidebar = style({
  selectors: { "&:empty": { display: "none" } },
})

globalStyle(`${mobilePanelNav}:not([hidden]) + ${mobilePanelSidebar}:not(:empty)`, {
  marginTop: vars.space.lg,
  paddingTop: vars.space.md,
  borderTop: `1px solid ${vars.color.border}`,
  "@media": {
    "(pointer: coarse)": { marginTop: vars.space.sm, paddingTop: vars.space.sm },
  },
})

globalStyle(`${mobilePanelSidebar} > aside`, {
  display: "block",
  width: "100%",
  padding: 0,
  borderInlineEnd: "none",
})
