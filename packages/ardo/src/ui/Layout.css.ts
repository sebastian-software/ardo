import { globalStyle, style } from "@vanilla-extract/css"

import { backToTop, backToTopClearance, backToTopClearanceValue } from "./BackToTop.css"
import { vars } from "./theme/contract.css"
import {
  compactFrame,
  frameMaxWidth,
  frameResponsive,
  pageFrameMaxWidth,
  stickyHeaderHeight,
} from "./page-frame"

export const pageFrame = style({
  vars: { "--ardo-frame-max-width": pageFrameMaxWidth },
  width: "100%",
  maxWidth: frameMaxWidth,
  marginInline: "auto",
  containerType: "inline-size",
  containerName: "ardo-page-frame",
  selectors: {
    '&[data-ardo-frame="viewport"]': {
      vars: { "--ardo-frame-max-width": "none" },
    },
  },
})

const documentLayout = {
  height: "auto",
  minHeight: "100dvh",
  overflow: "visible",
}
const documentContainer = {
  flex: "1 0 auto",
  minHeight: "auto",
}
const compactMainPadding = `0 ${vars.space.md} ${vars.space.xl}`
const documentScroller = {
  minHeight: "auto",
  overflowY: "visible" as const,
}

export const layout = style({
  height: "100dvh",
  width: "100%",
  display: "flex",
  flexDirection: "column",
  background: vars.color.sidebarBg,
  overflow: "hidden",
  "@media": {
    [compactFrame]: documentLayout,
  },
})

export const layoutContainer = style({
  display: "flex",
  flex: 1,
  width: "100%",
  minHeight: 0,
  "@media": {
    [compactFrame]: documentContainer,
  },
})

export const withHeader = style({
  paddingTop: stickyHeaderHeight,
  "@media": {
    [compactFrame]: { vars: { "--ardo-outline-top": stickyHeaderHeight } },
  },
})

globalStyle(`${pageFrame} > .ardo-header`, {
  "@media": {
    [compactFrame]: { position: "sticky", top: 0, width: "100%", flexShrink: 0 },
  },
})

globalStyle(`${pageFrame}:has(> ${backToTop})`, {
  vars: { [backToTopClearance]: backToTopClearanceValue },
})

globalStyle(`${pageFrame}:has(> .ardo-header) > ${withHeader}`, {
  "@media": {
    [compactFrame]: { paddingTop: 0 },
  },
})

// Focus moves here programmatically, so the page does not draw a ring around the whole content.
export const mainTarget = style({
  selectors: {
    "&:focus": { outline: "none" },
  },
})

// Holds main and the footer after it. Wide viewport frames scroll this element instead of the
// document, so the sidebar and header stay in place.
export const scroller = style({
  flex: 1,
  minWidth: 0,
  width: "100%",
  // A flex column lets main grow on short pages, which keeps the footer at the bottom.
  display: "flex",
  flexDirection: "column",
  background: vars.color.bg,
  overflowY: "auto",
  scrollPaddingTop: vars.space["2xl"],
  "@media": {
    [compactFrame]: documentScroller,
  },
})

export const main = style({
  // Grow to fill short pages, but never shrink below the content: the scroller scrolls instead.
  flex: "1 0 auto",
  minWidth: 0,
  width: "100%",
  // Flex column so the content region (docPage has flex: 1) grows to fill short pages.
  display: "flex",
  flexDirection: "column",
  padding: `0 ${vars.space.xl} ${vars.space.xl}`,
  ...frameResponsive({
    [compactFrame]: {
      padding: compactMainPadding,
    },
  }),
})

// A following footer starts right after the content, as it did when it sat inside main.
globalStyle(`${main}:not(:last-child)`, { paddingBottom: 0 })

// Resolve container-relative type inside the frame, including on plain bare routes.
export const readingSize = style({ fontSize: vars.font.size })

/** Opt-in document scrolling for sites that own chrome outside Ardo's frame. */
export const documentScroll = style({
  ...documentLayout,
  vars: { "--ardo-outline-top": stickyHeaderHeight },
})
export const documentScrollContainer = style(documentContainer)
export const documentScrollScroller = style(documentScroller)

globalStyle(`${documentScroll} .ardo-sidebar`, {
  position: "sticky",
  top: stickyHeaderHeight,
  alignSelf: "flex-start",
  height: `calc(100dvh - ${stickyHeaderHeight})`,
})

globalStyle(`${documentScroll} .ardo-page-rail`, {
  top: `calc(${stickyHeaderHeight} + ${vars.space.xl})`,
})

export const home = style({
  height: "auto",
  minHeight: "100dvh",
  overflow: "visible",
  background: "transparent",
})

export const homeMain = style({
  paddingTop: vars.layout.headerHeight,
})

export const skipLink = style({
  position: "absolute",
  top: "-100%",
  insetInlineStart: vars.space.md,
  zIndex: 200,
  padding: `0.75rem ${vars.space.lg}`,
  background: vars.color.brand,
  color: vars.color.brandInk,
  fontWeight: 600,
  fontSize: vars.fontSize.sm,
  textDecoration: "none",
  borderRadius: vars.radius.base,
  boxShadow: vars.color.shadowMd,
  selectors: {
    "&:focus": {
      top: vars.space.md,
    },
  },
})

// Print engines paginate the document, not inner scrollers, so release the
// viewport frame and let the article flow across pages without site chrome.
globalStyle(`${pageFrame}, ${pageFrame} ${scroller}`, {
  "@media": {
    print: {
      height: "auto",
      minHeight: 0,
      overflow: "visible",
      background: "transparent",
    },
  },
})

globalStyle(`${pageFrame} ${withHeader}`, {
  "@media": {
    print: { paddingTop: 0 },
  },
})

// `body` outranks the single-class component rules that set these elements' display.
globalStyle(
  [
    skipLink,
    ".ardo-header",
    ".ardo-sidebar",
    ".ardo-mobile-panel",
    ".ardo-page-rail",
    ".ardo-toc",
    ".ardo-page-outline",
    ".ardo-page-actions",
    ".ardo-copy-button",
    ".ardo-back-to-top",
  ]
    .map((selector) => `body ${selector}`)
    .join(", "),
  {
    "@media": {
      print: { display: "none" },
    },
  }
)

// Paper cannot scroll sideways, so long code lines wrap instead of being cut off.
globalStyle("body .ardo-code-block pre", {
  "@media": {
    print: {
      whiteSpace: "pre-wrap",
      overflowWrap: "anywhere",
    },
  },
})
