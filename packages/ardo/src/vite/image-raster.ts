import type Sharp from "sharp"
import type { Metadata, OutputInfo } from "sharp"
import type { ImageMimeType } from "../images/types"
import type { CropRectangle } from "./image-framing"
import { loadSharp } from "./sharp-loader"

/** Decoded pixels, plus the sharp instance that is loaded once a raster exists. */
export type Raster = { data: Buffer; info: OutputInfo; sharp: typeof Sharp }

export async function readMetadata(source: Buffer): Promise<Metadata> {
  const sharp = await loadSharp()
  return sharp(source).metadata()
}

/** Applies the orientation and drops metadata, keeping the size and the JPEG or PNG format. */
export async function encodeShareImage(
  source: Buffer
): Promise<{ output: Buffer; extension: "jpg" | "png" }> {
  const sharp = await loadSharp()
  const { format } = await sharp(source).metadata()
  if (format !== "jpeg" && format !== "png") throw new Error("Share images must be JPEG or PNG.")
  const image = sharp(source).autoOrient()
  const output = await (format === "png" ? image.png() : image.jpeg({ quality: 90 })).toBuffer()
  return { output, extension: format === "png" ? "png" : "jpg" }
}

/** Raw oriented pixels are shared by all the full renditions and inline previews. */
export async function readRaster(source: Buffer): Promise<Raster> {
  const sharp = await loadSharp()
  const { data, info } = await sharp(source)
    .autoOrient()
    .raw()
    .toBuffer({ resolveWithObject: true })
  return { data, info, sharp }
}

export function cropRaster(raster: Raster, crop: CropRectangle) {
  return raster
    .sharp(raster.data, {
      raw: { width: raster.info.width, height: raster.info.height, channels: raster.info.channels },
    })
    .extract(crop)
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
