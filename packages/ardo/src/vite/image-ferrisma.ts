import type {
  ImageCropRectangle,
  ImagesConfig,
  ImagePreset,
  PostImage,
  ImageCropFamily,
} from "../images/types"
import { cachedRasterImage } from "./image-cache"
import type { ImageAsset, ImageInput } from "./image-pipeline"
import { readMetadata, renderPlaceholder, type Raster } from "./image-raster"

/** Ardo owns upright composition planning. Only rendition encoding moves to Ferrisma. */
async function ferrismaRenditions(
  render: NonNullable<ImagesConfig["ferrisma"]>,
  source: Buffer,
  { crop, widths }: { crop: ImageCropRectangle; widths: number[] }
) {
  const result = await render(source, { crop: { ...crop }, widths: [...widths], formats: ["webp"] })
  const { left, top, width, height } = result.crop
  if (left !== crop.left || top !== crop.top || width !== crop.width || height !== crop.height)
    throw new Error("Ferrisma returned a different crop.")
  if (result.variants.length !== widths.length)
    throw new Error("Ferrisma returned an unexpected rendition count.")
  const outputs = []
  for (const target of widths) {
    const expectedHeight = Math.max(1, Math.round((target * height) / width))
    const variant = result.variants.find((item) => item.width === target)
    if (variant?.format !== "webp" || variant.height !== expectedHeight)
      throw new Error(`Ferrisma did not return the requested ${target}×${expectedHeight} WebP.`)
    const data = Buffer.from(variant.data)
    const actual = await readMetadata(data)
    if (
      actual.format !== "webp" ||
      actual.width !== target ||
      actual.height !== expectedHeight ||
      (actual.orientation ?? 1) !== 1 ||
      (actual.pages ?? 1) !== 1
    )
      throw new Error("Ferrisma bytes do not match the rendition metadata.")
    outputs.push({ data, width: target, height: expectedHeight })
  }
  return outputs
}

/** Publish only complete results. The worker handles caching independently of sharp. */
export async function prepareRaster(
  { source, format }: { source: Buffer; format: string },
  context: ImageInput & { preset: ImagePreset },
  render: (
    assets: Map<string, ImageAsset>,
    ferrisma?: ImagesConfig["ferrisma"]
  ) => Promise<PostImage>
): Promise<PostImage> {
  const renderer = format === "jpeg" ? context.config?.ferrisma : undefined
  if (renderer == null) return cachedRasterImage(source, context, render)
  const assets = new Map<string, ImageAsset>()
  const image = await render(assets, renderer)
  for (const [name, asset] of assets) context.assets.set(name, asset)
  return image
}

export async function renderFerrismaFamily(
  renderer: NonNullable<ImagesConfig["ferrisma"]>,
  plan: {
    source: Buffer
    composition: ImageCropFamily["composition"]
    crop: ImageCropRectangle
    widths: number[]
    raster: Raster
    preview?: boolean
  },
  store: (bytes: Buffer) => string
): Promise<ImageCropFamily> {
  const variants = await ferrismaRenditions(renderer, plan.source, plan)
  return {
    composition: plan.composition,
    type: "image/webp",
    renditions: variants.map(({ width, height, data }) => ({ width, height, src: store(data) })),
    ...(plan.preview === true
      ? { placeholder: await renderPlaceholder(plan.raster, plan.crop, "image/webp") }
      : {}),
  }
}
