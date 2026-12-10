import { globalStyle, style } from "@vanilla-extract/css"

import { vars } from "../theme/contract.css"

export const steps = style({
  margin: "24px 0",
})

globalStyle(`${steps} ol`, {
  listStyle: "none",
  paddingInlineStart: 0,
  counterReset: "ardo-step",
})

globalStyle(`${steps} ol > li`, {
  // Content styles give every ol decimal markers; the step circle replaces them.
  listStyle: "none",
  position: "relative",
  paddingInlineStart: "48px",
  paddingBottom: "24px",
  counterIncrement: "ardo-step",
  marginBottom: 0,
})

globalStyle(`${steps} ol > li:last-child`, {
  paddingBottom: 0,
})

globalStyle(`${steps} ol > li::before`, {
  content: "counter(ardo-step)",
  position: "absolute",
  insetInlineStart: 0,
  top: "2px",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  width: "32px",
  height: "32px",
  borderRadius: "50%",
  background: vars.color.brand,
  color: vars.color.brandInk,
  fontSize: "14px",
  fontWeight: 700,
  lineHeight: 1,
  flexShrink: 0,
})

globalStyle(`${steps} ol > li::after`, {
  content: '""',
  position: "absolute",
  insetInlineStart: "15px",
  top: "38px",
  bottom: 0,
  width: "2px",
  background: vars.color.border,
})

globalStyle(`${steps} ol > li:last-child::after`, {
  display: "none",
})

globalStyle(`.ardo-content ${steps} ol`, {
  paddingInlineStart: 0,
  maxWidth: "none",
})

globalStyle(`.ardo-content ${steps} ol > li`, {
  paddingInlineStart: "48px",
  marginBottom: 0,
})

globalStyle(`${steps} ol > li::marker, .ardo-content ${steps} ol > li::marker`, {
  content: "none",
})
