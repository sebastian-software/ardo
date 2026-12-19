import { fallbackVar, style } from "@vanilla-extract/css"

import { vars } from "./theme/contract.css"
import { backToTopClearance } from "./BackToTop.css"
import { compactFrame, frameResponsive, narrowFrame, wideFrame } from "./page-frame"

/**
 * 3-column layout: Sidebar (fixed) | Content (fluid) | TOC (fixed)
 *
 * The grid spans the main area so the rail sits at its right edge, mirroring
 * the sidebar on the left. The article keeps its own measure and centers in
 * the space between them.
 */
export const docPage = style({
  display: "grid",
  flex: 1,
  minWidth: 0,
  width: "100%",
  gridTemplateColumns: `minmax(0, 1fr) ${vars.layout.tocWidth}`,
  gap: vars.space.xl,
  paddingTop: vars.space["2xl"],
  // Breathing room before the footer band on tall pages; on short pages the
  // grid's flex: 1 grows and the footer sits at the bottom of the viewport.
  paddingBottom: vars.space["3xl"],
  selectors: {
    '&[data-rail="false"]': {
      gridTemplateColumns: "minmax(0, 1fr)",
    },
  },
  ...frameResponsive({
    [narrowFrame]: {
      gridTemplateColumns: "minmax(0, 1fr)",
    },
    [compactFrame]: {
      paddingTop: vars.space.xl,
    },
  }),
  "@media": {
    // The page rail does not print, so the article takes the full width.
    print: {
      gridTemplateColumns: "minmax(0, 1fr)",
    },
  },
})

export const contentContainer = style({
  minWidth: 0,
  width: "100%",
  maxWidth: "100%",
  selectors: {
    [`${docPage} > &`]: {
      maxWidth: vars.layout.contentMaxWidth,
      marginInline: "auto",
    },
    // Wide reference pages share the page container's width with the rail.
    [`${docPage}[data-content-width="page"] > &`]: {
      maxWidth: `calc(${vars.layout.pageMaxWidth} - ${vars.layout.tocWidth} - ${vars.space.xl})`,
    },
    [`${docPage}[data-content-width="page"][data-rail="false"] > &`]: {
      maxWidth: vars.layout.pageMaxWidth,
    },
  },
})

export const contentHeader = style({
  marginBottom: vars.space.xl,
  paddingBottom: vars.space.sm,
})

export const contentTitle = style({
  fontSize: vars.fontSize["4xl"],
  fontFamily: vars.font.familyHeading,
  fontWeight: 700,
  lineHeight: 1.08,
  letterSpacing: "-0.01em",
  marginBottom: vars.space.sm,
  overflowWrap: "break-word",
  textWrap: "balance",
})

export const contentDescription = style({
  fontSize: vars.fontSize.lg,
  color: vars.color.textLight,
  lineHeight: 1.65,
  maxWidth: vars.layout.contentMaxWidth,
  overflowWrap: "break-word",
  textWrap: "pretty",
})

export const contentBody = style({
  lineHeight: vars.font.lineHeight,
  overflowWrap: "break-word",
})

export const narrowPageMeta = style({
  ...frameResponsive({
    [narrowFrame]: { display: "block" },
    [wideFrame]: { display: "none" },
  }),
})

export const pageRail = style({
  width: vars.layout.tocWidth,
  position: "sticky",
  top: vars.space.xl,
  alignSelf: "start",
  // A long outline ends above the back-to-top button while the layout renders one.
  maxHeight: `calc(100dvh - ${vars.layout.headerHeight} - ${vars.space["2xl"]} - ${fallbackVar(backToTopClearance, "0px")})`,
  padding: `${vars.space.xs} 0 ${vars.space.lg}`,
  overflowY: "auto",
  // No background, border, radius or shadow — the right column is a column,
  // not a card. Matches the rail-less pattern of Mintlify, Vercel, React,
  // Tailwind, VitePress, Stripe, Linear.
  ...frameResponsive({
    [narrowFrame]: {
      display: "none",
    },
  }),
})

export const pageRailSection = style({
  padding: `${vars.space.md} 0`,
  selectors: {
    "&:first-child": {
      paddingTop: 0,
    },
    "&:not(:last-child)": {
      borderBottom: `1px solid ${vars.color.borderLight}`,
    },
  },
})

export const pageRailTitle = style({
  fontSize: vars.fontSize.xs,
  fontWeight: 600,
  textTransform: "uppercase",
  letterSpacing: "0.08em",
  color: vars.color.textLighter,
  marginBottom: vars.space.sm,
})

export const pageRailText = style({
  display: "flex",
  alignItems: "center",
  gap: vars.space.xs,
  fontSize: vars.fontSize.sm,
  lineHeight: 1.5,
  color: vars.color.textLight,
})

export const pageRailLink = style({
  display: "inline-flex",
  alignItems: "center",
  gap: vars.space.xs,
  color: vars.color.text,
  textDecoration: "none",
  fontSize: vars.fontSize.sm,
  fontWeight: 500,
  transition: `color ${vars.transition.fast}`,
  selectors: {
    "&:hover": {
      color: vars.color.accent,
    },
  },
})
