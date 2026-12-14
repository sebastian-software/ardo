import { globalStyle, style } from "@vanilla-extract/css"

import { vars } from "./theme/contract.css"

export const ardoContent = style({})
export const taskLabel = style({ display: "contents" })
// Prose defaults must yield to components embedded in Markdown and MDX.
const c = `:where(.${ardoContent})`

globalStyle(`${c} h1, ${c} h2, ${c} h3, ${c} h4, ${c} h5, ${c} h6`, {
  fontFamily: vars.font.familyHeading,
  fontWeight: 600,
  lineHeight: 1.22,
  marginBottom: vars.space.md,
  letterSpacing: "-0.01em",
  maxWidth: vars.layout.contentMaxWidth,
  textWrap: "balance",
})

globalStyle(`${c} h1`, {
  fontSize: vars.fontSize["3xl"],
  fontWeight: 700,
  letterSpacing: "-0.02em",
  marginTop: vars.space["2xl"],
})

// h2 opens a major section — generous separation above plus a hairline rule
// so long pages get visible structure while scanning.
globalStyle(`${c} h2`, {
  fontSize: vars.fontSize["2xl"],
  // The section rule spans the column, like code blocks and tables below it.
  maxWidth: "none",
  marginTop: vars.space["2xl"],
  paddingTop: vars.space.lg,
  borderTop: `1px solid ${vars.color.divider}`,
})

// No rule when the h2 directly follows the page title or another heading —
// it would read as a stray line inside one heading group.
globalStyle(`${c} :is(h1,h2,h3,h4,h5,h6) + h2, ${c} > h2:first-child`, {
  paddingTop: 0,
  borderTop: "none",
})

// h3/h4 are subsections — they live inside a section, so they sit closer.
globalStyle(`${c} h3`, {
  fontSize: vars.fontSize.lg,
  fontWeight: 600,
  marginTop: vars.space.xl,
})

globalStyle(`${c} h4`, {
  fontSize: vars.fontSize.base,
  fontWeight: 600,
  marginTop: vars.space.lg,
})

globalStyle(`${c} h5, ${c} h6`, {
  fontSize: vars.fontSize.sm,
  color: vars.color.textLight,
  marginTop: vars.space.lg,
})

// A heading directly after another heading is part of the same group —
// drop the section gap so they read as one unit, not two sections.
globalStyle(`${c} :is(h1,h2,h3,h4,h5,h6) + :is(h2,h3,h4,h5,h6)`, { marginTop: vars.space.sm })

// The first block in the content body sits right under the page title —
// no leading gap of its own.
globalStyle(`${c} > :first-child`, {
  marginTop: 0,
})

globalStyle(`${c} p`, {
  marginBottom: vars.space.lg,
  maxWidth: vars.layout.contentMaxWidth,
  fontSize: vars.fontSize.base,
  lineHeight: vars.font.lineHeight,
  overflowWrap: "break-word",
  textWrap: "pretty",
})

// Post metadata shares prose links without inheriting paragraph and list styles.
export const contentLinks = style({})
const links = `:where(.${ardoContent}, .${contentLinks}) a`
globalStyle(links, {
  color: vars.color.brand,
  textDecoration: "underline",
  textDecorationColor: `color-mix(in oklch, ${vars.color.brand} 35%, transparent)`,
  textDecorationThickness: "1px",
  textUnderlineOffset: "3px",
  transition: `text-decoration-color ${vars.transition.fast}`,
})

globalStyle(`${links}:hover`, {
  textDecorationColor: vars.color.brand,
})

globalStyle(`${c} ul`, {
  listStyle: "disc",
  marginBottom: vars.space.lg,
  paddingInlineStart: vars.space.lg,
  maxWidth: vars.layout.contentMaxWidth,
  textWrap: "pretty",
})

globalStyle(`${c} ol`, {
  listStyle: "decimal",
  marginBottom: vars.space.lg,
  paddingInlineStart: vars.space.lg,
  maxWidth: vars.layout.contentMaxWidth,
  textWrap: "pretty",
})

// Task list items carry their own checkbox, so they need no bullet as well.
globalStyle(`${c} li:has(> input[type="checkbox"])`, {
  listStyle: "none",
  marginInlineStart: `calc(-1 * ${vars.space.lg})`,
})

globalStyle(`${c} ul ul, ${c} ol ul`, {
  listStyle: "circle",
})

globalStyle(`${c} ul ul ul, ${c} ol ul ul`, {
  listStyle: "square",
})

globalStyle(`${c} ul ol, ${c} ol ol`, {
  listStyle: "lower-alpha",
})

globalStyle(`${c} li`, {
  marginBottom: vars.space.xs,
  lineHeight: vars.font.lineHeight,
  overflowWrap: "break-word",
  textWrap: "pretty",
})

globalStyle(`${c} li::marker`, {
  color: vars.color.textLighter,
})

globalStyle(`${c} blockquote`, {
  margin: `${vars.space.lg} 0`,
  padding: `${vars.space.md} ${vars.space.lg}`,
  border: `1px solid color-mix(in oklch, ${vars.color.brand} 16%, ${vars.color.border})`,
  background: `color-mix(in oklch, ${vars.color.brandSubtle} 55%, ${vars.color.bg})`,
  borderRadius: vars.radius.base,
  boxShadow: vars.color.surfaceInset,
  color: vars.color.text,
  fontSize: vars.fontSize.base,
  maxWidth: vars.layout.contentMaxWidth,
})

globalStyle(`${c} hr`, {
  margin: `${vars.space.xl} 0`,
  border: "none",
  height: "1px",
  background: `linear-gradient(90deg, ${vars.color.border} 0%, transparent 100%)`,
})

/**
 * Markdown tables render inside this scroll box, so a wide table scrolls on its
 * own while the table itself stays a real table and its rows span the width.
 */
export const tableScroll = style({
  overflowX: "auto",
  margin: `${vars.space.lg} 0`,
  borderRadius: vars.radius.base,
  border: `1px solid ${vars.color.border}`,
  background: vars.color.bg,
  selectors: {
    "&:focus-visible": {
      outline: `2px solid ${vars.color.focusRing}`,
      outlineOffset: "2px",
    },
  },
})

globalStyle(`${c} table`, {
  width: "100%",
  margin: `${vars.space.lg} 0`,
  borderCollapse: "collapse",
  fontSize: vars.fontSize.sm,
  border: `1px solid ${vars.color.border}`,
  background: vars.color.bg,
})

globalStyle(`${tableScroll} > table`, {
  margin: 0,
  border: "none",
})

globalStyle(`${c} tr:last-child > td`, {
  borderBottom: "none",
})

globalStyle(`${c} th, ${c} td`, {
  padding: `${vars.space.sm} ${vars.space.md}`,
  borderBottom: `1px solid ${vars.color.borderLight}`,
  textAlign: "start",
})

globalStyle(`${c} th`, {
  background: vars.color.bgSoft,
  fontWeight: 600,
})

globalStyle(`${c} img`, {
  maxWidth: "100%",
  borderRadius: vars.radius.base,
  border: `1px solid ${vars.color.border}`,
  boxShadow: vars.color.shadowSm,
})

// Inline code
globalStyle(`${c} code`, {
  fontFamily: vars.font.mono,
  fontSize: "0.875em",
  padding: "0.125rem 0.375rem",
  background: vars.color.bgSoft,
  border: `1px solid ${vars.color.borderLight}`,
  borderRadius: vars.radius.sm,
  fontWeight: 500,
})

globalStyle(`${c} pre code`, {
  padding: 0,
  background: "none",
  border: "none",
  fontWeight: 400,
})
