import { style } from "@vanilla-extract/css"

import { vars } from "../ui/theme/contract.css"

export const headingAnchor = style({
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  verticalAlign: "middle",
  width: "1.5rem",
  height: "1.5rem",
  marginInlineStart: vars.space.xs,
  borderRadius: vars.radius.sm,
  opacity: 0,
  selectors: {
    ":is(h2, h3, h4):hover &": { opacity: 1 },
    "&:focus-visible": {
      opacity: 1,
      outline: `2px solid ${vars.color.focusRing}`,
      outlineOffset: 2,
    },
  },
  "@media": {
    "(hover: none)": { opacity: 1 },
    print: { display: "none" },
  },
})
