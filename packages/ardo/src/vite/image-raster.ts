import sharp, { type OutputInfo } from "sharp"
import type { ImageMimeType } from "../images/types"
import type { CropRectangle } from "./image-framing"

export type Raster = { data: Buffer; info: OutputInfo }

/** Raw oriented pixels are shared by all the full renditions and inline previews. */
export function readRaster(source: Buffer): Promise<Raster> {
  return sharp(source).autoOrient().raw().toBuffer({ resolveWithObject: true })
}

export function cropRaster(raster: Raster, crop: CropRectangle) {
  return sharp(raster.data, {
    raw: { width: raster.info.width, height: raster.info.height, channels: raster.info.channels },
  }).extract(crop)
}

const placeholderFormats = {
  "image/avif": "avif",
  "image/webp": "webp",
  "image/jpeg": "jpeg",
  "image/png": "png",
} as const

export async function renderPlaceholder(
  raster: Raster,
  crop: CropRectangle,
  type: ImageMimeType = "image/avif"
): Promise<string> {
  const bytes = await cropRaster(raster, crop)
    .resize({ width: 32, height: 32, fit: "inside", withoutEnlargement: true })
    .toColourspace("srgb")
    .toFormat(placeholderFormats[type], { quality: 48 })
    .toBuffer()
  return `data:${type};base64,${bytes.toString("base64")}`
}

export function renditionWidths(configured: number[] | undefined, max: number): number[] {
  const widths = configured ?? [384, 640, 960, 1280, 1920]
  if (
    widths.length === 0 ||
    widths.some((value) => !Number.isInteger(value) || value <= 0 || value > 8192)
  )
    throw new Error("Image widths must be positive integers no greater than 8192.")
  return [
    ...new Set([...widths.filter((value) => value <= max), Math.min(max, Math.max(...widths))]),
  ].sort((a, b) => a - b)
}
