import { keyframes, style } from "@vanilla-extract/css"

const reveal = keyframes({ from: { opacity: 0.25 }, to: { opacity: 1 } })

export const frame = style({
  position: "relative",
  display: "inline-grid",
  maxWidth: "100%",
  gridTemplateColumns: "minmax(0, 1fr)",
})

export const preview = style({
  position: "absolute",
  inset: 0,
  overflow: "hidden",
  pointerEvents: "none",
  selectors: { "[data-image-ready] > &": { visibility: "hidden" } },
  "@media": {
    "(scripting: none)": { display: "none" },
    "(prefers-reduced-motion: no-preference)": {
      selectors: { '[data-image-ready="fade"] > &': { transition: "visibility 0s 160ms" } },
    },
  },
})

export const previewImage = style({
  display: "block",
  width: "100%",
  height: "100%",
  filter: "blur(2px)",
  transform: "scale(1.02)",
})

export const finalPicture = style({ position: "relative" })
export const finalImage = style({
  display: "block",
  "@media": {
    "(prefers-reduced-motion: no-preference)": {
      selectors: {
        '[data-image-ready="fade"] > picture > &': { animation: `${reveal} 160ms ease-out` },
      },
    },
  },
})
