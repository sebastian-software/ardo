import { globalStyle, style } from "@vanilla-extract/css"

import { vars } from "../theme/contract.css"

const brandBorder = `color-mix(in oklch, ${vars.color.brand} 34%, ${vars.color.border})`
const brandRing = `color-mix(in oklch, ${vars.color.brand} 14%, transparent)`

export const cardGroup = style({
  display: "grid",
  gridTemplateColumns: "repeat(var(--ardo-card-cols, 2), minmax(0, 1fr))",
  gap: "16px",
  margin: "24px 0",
  selectors: {
    '&[data-cols="1"]': {
      vars: {
        "--ardo-card-cols": "1",
      },
    },
    '&[data-cols="2"]': {
      vars: {
        "--ardo-card-cols": "2",
      },
    },
    '&[data-cols="3"]': {
      vars: {
        "--ardo-card-cols": "3",
      },
    },
    '&[data-cols="4"]': {
      vars: {
        "--ardo-card-cols": "4",
      },
    },
  },
  "@media": {
    "(max-width: 900px)": {
      gridTemplateColumns: "repeat(min(var(--ardo-card-cols, 2), 2), minmax(0, 1fr))",
    },
    "(max-width: 640px)": {
      gridTemplateColumns: "minmax(0, 1fr)",
    },
  },
})

export const card = style({
  display: "flex",
  flexDirection: "column",
  minHeight: "100%",
  minWidth: 0,
  overflowWrap: "anywhere",
  padding: vars.space.lg,
  border: `1px solid ${vars.color.border}`,
  borderRadius: vars.radius.lg,
  background: vars.color.surfaceCard,
  boxShadow: `${vars.color.shadowSm}, ${vars.color.surfaceInset}`,
  color: vars.color.text,
  textDecoration: "none",
  transition: `border-color ${vars.transition.base}, box-shadow ${vars.transition.base}, transform ${vars.transition.base}`,
  "@media": {
    "(prefers-reduced-motion: reduce)": {
      transition: "none",
    },
  },
})

// The title link stretches over the whole card, so the card stays one click
// target without wrapping links that authors put in the body.
export const cardTitleLink = style({
  color: "inherit",
  textDecoration: "none",
  selectors: {
    "&:hover": {
      color: "inherit",
      textDecoration: "none",
    },
    "&:focus-visible": {
      // The card draws the focus ring around its whole surface.
      outline: "none",
    },
    "&::after": {
      content: '""',
      position: "absolute",
      inset: 0,
      borderRadius: vars.radius.lg,
    },
  },
})

export const cardLink = style([
  card,
  {
    position: "relative",
    selectors: {
      "&:hover": {
        borderColor: brandBorder,
        boxShadow: `${vars.color.shadowMd}, ${vars.color.surfaceInset}, 0 0 0 1px ${brandRing}`,
      },
      [`&:has(${cardTitleLink}:focus-visible)`]: {
        // Forced-colors mode drops box-shadow but paints this outline in a system color.
        outline: "2px solid transparent",
        boxShadow: `0 0 0 3px ${vars.color.ring}`,
      },
    },
    "@media": {
      "(hover: hover)": {
        selectors: {
          "&:hover": {
            transform: "translateY(-2px)",
          },
        },
      },
      "(prefers-reduced-motion: reduce)": {
        transition: "none",
        selectors: {
          "&:hover": {
            transform: "none",
          },
        },
      },
    },
  },
])

export const cardHeader = style({
  display: "flex",
  alignItems: "center",
  gap: "10px",
  minWidth: 0,
})

export const cardIcon = style({
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  flex: "0 0 auto",
  width: "32px",
  height: "32px",
  borderRadius: vars.radius.base,
  background: `linear-gradient(180deg, color-mix(in oklch, ${vars.color.brandSubtle} 60%, ${vars.color.bg}) 0%, ${vars.color.brandSubtle} 100%)`,
  border: `1px solid color-mix(in oklch, ${vars.color.brand} 16%, ${vars.color.border})`,
  color: vars.color.brand,
})

export const cardTitle = style({
  margin: 0,
  minWidth: 0,
  overflowWrap: "anywhere",
  fontSize: "16px",
  fontWeight: 600,
  letterSpacing: "-0.01em",
  lineHeight: 1.35,
})

export const cardBody = style({
  display: "block",
  marginTop: vars.space.sm,
  color: vars.color.textLight,
  fontSize: "14px",
  lineHeight: 1.6,
})

// Prose margins inside the body would add to the card padding, leaving more
// space below the text than above it.
globalStyle(`${cardBody} > :first-child`, { marginTop: 0 })
globalStyle(`${cardBody} > :last-child`, { marginBottom: 0 })

// Links and controls in a linked card's body sit above the stretched title link.
globalStyle(
  `${cardLink} ${cardBody} :is(a, button, input, select, textarea, summary, [tabindex])`,
  {
    position: "relative",
    zIndex: 1,
  }
)
