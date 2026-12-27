import type { ImagesConfig } from "../images/types"

/** Adds each problem to `errors`, so they join the other config errors in one report. */
export function validateImagesConfig(images: ImagesConfig | undefined, errors: string[]): void {
  if (images === undefined) return
  if (images == null || typeof images !== "object" || Array.isArray(images)) {
    errors.push("images must be an object.")
    return
  }
  if (
    images.widths != null &&
    (!Array.isArray(images.widths) ||
      images.widths.length === 0 ||
      images.widths.some((width) => !Number.isInteger(width) || width <= 0 || width > 8192))
  )
    errors.push("images.widths must be positive integers no greater than 8192.")
  if (images.ferrisma !== undefined && typeof images.ferrisma !== "function")
    errors.push("images.ferrisma needs a render function.")
  if (images.ferrisma != null && images.provider != null)
    errors.push("images.ferrisma cannot be used with images.provider.")
  if (images.placeholder !== undefined && typeof images.placeholder !== "boolean")
    errors.push("images.placeholder must be true or false.")
  if (
    images.provider != null &&
    (typeof images.provider !== "object" ||
      typeof images.provider.source !== "function" ||
      typeof images.provider.url !== "function")
  )
    errors.push("images.provider needs synchronous source and url functions.")
}

/** The top-level values override the compatible publication defaults, field by field. */
export function resolveImagesConfig(
  images: ImagesConfig | undefined,
  legacy?: ImagesConfig
): ImagesConfig | undefined {
  if (
    (images?.provider ?? legacy?.provider) != null &&
    (images?.ferrisma ?? legacy?.ferrisma) != null
  )
    throw new Error("images.ferrisma cannot be used with images.provider.")
  if (images === undefined) return legacy
  return {
    ...legacy,
    ...images,
    ...(legacy?.presets == null && images.presets == null
      ? {}
      : { presets: { ...legacy?.presets, ...images.presets } }),
  }
}
