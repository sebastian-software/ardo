import { style } from "@vanilla-extract/css"

import { vars } from "./theme/contract.css"

export const breadcrumb = style({
  marginBottom: vars.space.md,
  fontSize: vars.fontSize.sm,
  color: vars.color.textLighter,
})

export const breadcrumbList = style({
  display: "flex",
  alignItems: "center",
  flexWrap: "wrap",
  gap: vars.space.sm,
  listStyle: "none",
  margin: 0,
  padding: 0,
})

export const breadcrumbItem = style({
  display: "flex",
  alignItems: "center",
  minWidth: 0,
  overflowWrap: "anywhere",
  gap: vars.space.sm,
})

export const breadcrumbLink = style({
  color: "inherit",
  textDecoration: "none",
  selectors: {
    "&:hover, &:focus-visible": { textDecoration: "underline", color: vars.color.text },
  },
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
