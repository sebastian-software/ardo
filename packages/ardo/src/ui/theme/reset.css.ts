import { globalStyle } from "@vanilla-extract/css"

import { vars } from "./contract.css"

globalStyle("*, *::before, *::after", {
  boxSizing: "border-box",
})

globalStyle("html", {
  scrollPaddingTop: `calc(${vars.layout.headerHeight} + env(safe-area-inset-top) + 32px)`,
  "@media": {
    "(prefers-reduced-motion: no-preference)": {
      scrollBehavior: "smooth",
    },
  },
})

globalStyle("body", {
  margin: 0,
  fontFamily: vars.font.family,
  fontSize: vars.font.size,
  lineHeight: vars.font.lineHeight,
  color: vars.color.text,
  background: vars.color.bg,
  WebkitFontSmoothing: "antialiased",
  MozOsxFontSmoothing: "grayscale",
  textRendering: "optimizeLegibility",
  overflowX: "hidden",
})

globalStyle("h1, h2, h3, h4, h5, h6", {
  textWrap: "balance",
})

// The UA stylesheet sets `font-family: monospace` on these elements, which
// beats any inherited stack and renders as Courier. Apply the theme mono
// stack directly.
globalStyle("code, kbd, samp, pre", {
  fontFamily: vars.font.mono,
})

globalStyle("::selection", {
  background: vars.color.brandSubtle,
})

globalStyle(":focus-visible", {
  outline: `2px solid ${vars.color.focusRing}`,
  outlineOffset: "2px",
})

globalStyle("button:focus-visible, a:focus-visible", {
  outline: `2px solid ${vars.color.focusRing}`,
  outlineOffset: "2px",
})
