import { createHash } from "node:crypto"
import fs from "node:fs/promises"
import path from "node:path"
import type { Metadata } from "sharp"
import type {
  ImageComposition,
  ImageCropFamily,
  ImagePreset,
  PostImage,
  PostImageInput,
  ImagesConfig,
} from "../images/types"
import { renderFerrismaFamily, prepareRaster } from "./image-ferrisma"
import { locatedSource } from "./image-metadata"
import { originalPostImage, resolveLocalImageFile, splitImageUrl } from "./image-source"
import { renderProviderImage } from "./image-provider"
import {
  cropRaster,
  encodeShareImage,
  readMetadata,
  readRaster,
  renderPlaceholder,
  renditionWidths,
  type Raster,
} from "./image-raster"
import { ardoImagePresets } from "../images/presets"
import { calculateImageCrop, type CropRectangle } from "./image-framing"
import { checkUntrustedSvg } from "./svg-safety"

export { calculateImageCrop } from "./image-framing"

export type ImageAsset = {
  fileName: string
  source: Buffer
  /** The source image, when this unchanged original would publish its GPS location. */
  gpsSource?: string
}
export type ImageInput = {
  image: PostImageInput
  sourceFile: string
  publicDir?: string
  contentRoot?: string
  root: string
  base: string
  config?: ImagesConfig
  assets: Map<string, ImageAsset>
  dependencies?: Set<string>
  /** Author portraits are used directly as AVIF and do not need an export image. */
  jpegFallback?: boolean
  assetFolder?: "images" | "posts"
  /** Co-located page images keep their original bytes unless images is configured. */
  originalOnly?: boolean
  /**
   * Set for `.md` routes and posts, the untrusted tier: an SVG outside `public/` that could run
   * script fails the build.
   */
  untrusted?: boolean
}
type ImageContext = ImageInput & { preset: ImagePreset; urlSuffix: string }
type Composition = { composition: ImageComposition; crop: CropRectangle }

export async function prepareImage(input: ImageInput): Promise<PostImage> {
  const { image } = input
  if (typeof image.src !== "string" || typeof image.alt !== "string")
    throw new TypeError(
      "Post images require src and alt strings (use an empty alt for decorative images)."
    )
  const preset: ImagePreset = input.originalOnly
    ? { fallback: "original", sizes: "100vw" }
    : readPreset(input)
  const { pathname: src, suffix: urlSuffix } = splitImageUrl(image.src)
  const context = { ...input, preset, urlSuffix }
  if (/^(?:https?:)?\/\//iu.test(image.src)) return remoteImage(context)
  const file = await resolveLocalImageFile({ ...input, image: { src } })
  input.dependencies?.add(file)
  try {
    const source = await fs.readFile(file)
    const metadata = await readMetadata(source)
    await checkUntrustedSvg({ source, format: metadata.format, file }, input)
    if (context.config?.provider != null)
      return await prepareProviderSource({ source, metadata, file }, context)
    return input.originalOnly || metadata.format === "svg" || (metadata.pages ?? 1) > 1
      ? await passthroughImage({ source, metadata, file }, context)
      : await prepareRaster({ source, format: metadata.format }, context, (assets, ferrisma) =>
          rasterImage(source, { ...context, assets }, ferrisma)
        )
  } catch (error) {
    throw new Error(
      `[ardo] Image ${file} in ${input.sourceFile}: ${error instanceof Error ? error.message : String(error)}`,
      { cause: error }
    )
  }
}

/** A prepared share image keeps its size and format; orientation is applied and metadata dropped. */
export async function prepareShareImage(
  input: Pick<
    ImageInput,
    "sourceFile" | "root" | "publicDir" | "contentRoot" | "base" | "assets" | "dependencies"
  > & {
    src: string
  }
): Promise<string> {
  const file = await resolveLocalImageFile({ ...input, image: { src: input.src } })
  input.dependencies?.add(file)
  try {
    const { output, extension } = await encodeShareImage(await fs.readFile(file))
    return storeImage(output, input, extension)
  } catch (error) {
    throw new Error(
      `[ardo] Image ${file} in ${input.sourceFile}: ${error instanceof Error ? error.message : String(error)}`,
      { cause: error }
    )
  }
}

async function prepareProviderSource(
  input: { source: Buffer; metadata: Metadata; file: string },
  context: ImageContext
): Promise<PostImage> {
  const { metadata } = input
  const swap = (metadata.orientation ?? 1) >= 5
  const width = (swap ? metadata.height : metadata.width) ?? 0
  const height = (swap ? metadata.width : metadata.height) ?? 0
  if (width <= 0 || height <= 0) throw new Error("Image dimensions are unavailable.")
  const passthrough = metadata.format === "svg" || (metadata.pages ?? 1) > 1
  if (passthrough && (context.image.core != null || context.image.frame != null))
    throw new Error("Framing SVG or animated images is unsupported; use a still raster image.")
  const plan = passthrough ? undefined : createImagePlan(context, { width, height })
  const gpsSource = await locatedSource(input, context.root)
  return renderProviderImage({ ...input, gpsSource, width, height, plan, context })
}

function remoteImage(context: ImageContext): PostImage {
  if (context.image.core != null || context.image.frame != null)
    throw new Error("Framing metadata is supported only for local images.")
  return originalPostImage(context, { src: context.image.src, width: 0, height: 0 })
}

/** SVG and animated images are published unchanged, with any metadata they carry. */
async function passthroughImage(
  input: { source: Buffer; metadata: Metadata; file: string },
  context: ImageContext
): Promise<PostImage> {
  if (context.image.core != null || context.image.frame != null)
    throw new Error("Framing SVG or animated images is unsupported; use a still raster image.")
  const gpsSource = await locatedSource(input, context.root)
  const src = storeImage(input.source, { ...context, gpsSource }, path.extname(input.file).slice(1))
  const { width = 0, height = 0 } = input.metadata
  return originalPostImage(context, { src: src + context.urlSuffix, width, height })
}

async function rasterImage(
  source: Buffer,
  context: ImageContext,
  ferrisma?: ImagesConfig["ferrisma"]
): Promise<PostImage> {
  const raster = await readRaster(source)
  const plan = createImagePlan(context, raster.info)
  const families: ImageCropFamily[] = []
  for (const family of plan.families)
    families.push(
      ferrisma == null
        ? await renderFamily({ raster, ...family }, context)
        : await renderFerrismaFamily(
            ferrisma,
            { ...family, source, raster, preview: context.config?.placeholder },
            (bytes) => storeImage(bytes, context, "webp")
          )
    )
  return {
    alt: context.image.alt,
    caption: context.image.caption,
    preset: context.preset,
    families,
    ...(context.jpegFallback === false
      ? {}
      : { fallback: await renderJpeg({ raster, ...plan.fallback }, context) }),
  }
}

export type ImagePlan = {
  families: Array<Composition & { widths: number[] }>
  fallback: Composition
}

/** Composition planning has no encoder or delivery-provider effects. */
export function createImagePlan(
  context: Pick<ImageContext, "image" | "preset" | "config">,
  size: { width: number; height: number }
): ImagePlan {
  const { width, height } = size
  const framed = context.image.core != null || context.image.frame != null
  const compositions: Composition[] = framed
    ? framedCompositions(context.image, size)
    : [{ composition: "original", crop: { left: 0, top: 0, width, height } }]
  if (
    framed &&
    [
      context.preset.fallback,
      ...(context.preset.sources ?? []).map((entry) => entry.composition),
    ].includes("original")
  )
    throw new Error(
      "A framed image preset must select 16:10 or 4:3; the original is not generated."
    )
  const fallback = compositions.find(
    (entry) => entry.composition === "original" || entry.composition === context.preset.fallback
  )
  if (fallback == null)
    throw new Error(`Image preset requests unavailable composition ${context.preset.fallback}.`)
  return {
    families: compositions.map((entry) => ({
      ...entry,
      widths: renditionWidths(context.config?.widths, entry.crop.width),
    })),
    fallback,
  }
}

function framedCompositions(
  image: PostImageInput,
  size: { width: number; height: number }
): Composition[] {
  return (
    [
      ["16:10", [8, 5]],
      ["4:3", [4, 3]],
    ] as const
  ).map(([composition, ratio]) => {
    try {
      return {
        composition,
        crop: calculateImageCrop({
          ...size,
          ratio,
          core: image.core,
          frame: image.frame,
          margin: image.margin,
        }),
      }
    } catch (error) {
      throw new Error(`${composition}: ${error instanceof Error ? error.message : String(error)}`, {
        cause: error,
      })
    }
  })
}

async function renderFamily(
  input: Composition & { raster: Raster; widths: number[] },
  context: ImageContext
): Promise<ImageCropFamily> {
  const { crop, raster } = input
  const renditions = []
  for (const width of input.widths) {
    const output = await cropRaster(raster, crop)
      .resize({ width, withoutEnlargement: true })
      .toColourspace("srgb")
      .avif({ quality: 55, effort: 4 })
      .toBuffer({ resolveWithObject: true })
    renditions.push({
      src: storeImage(output.data, context, "avif"),
      width: output.info.width,
      height: output.info.height,
    })
  }
  const placeholder =
    context.config?.placeholder === true ? await renderPlaceholder(raster, crop) : undefined
  return {
    composition: input.composition,
    renditions,
    ...(placeholder == null ? {} : { placeholder }),
  }
}

async function renderJpeg(
  { raster, crop }: Composition & { raster: Raster },
  context: ImageContext
) {
  const output = await cropRaster(raster, crop)
    .resize({ width: 1280, withoutEnlargement: true })
    .toColourspace("srgb")
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 82 })
    .toBuffer({ resolveWithObject: true })
  return {
    src: storeImage(output.data, context, "jpg"),
    width: output.info.width,
    height: output.info.height,
  }
}

function storeImage(
  source: Buffer,
  context: Pick<ImageInput, "assets" | "base" | "assetFolder"> & Pick<ImageAsset, "gpsSource">,
  extension: string
): string {
  const hash = createHash("sha256").update(source).digest("hex").slice(0, 20)
  const fileName = `assets/${context.assetFolder ?? "posts"}/${hash}.${extension}`
  const { gpsSource } = context
  context.assets.set(fileName, { fileName, source, ...(gpsSource == null ? {} : { gpsSource }) })
  return `${context.base}${fileName}`
}

function validComposition(composition: unknown): boolean {
  return composition === "original" || composition === "16:10" || composition === "4:3"
}
function readPreset(input: ImageInput): ImagePreset {
  const preset = { ...ardoImagePresets, ...input.config?.presets }[input.image.preset ?? "article"]
  if (preset == null) throw new Error(`Unknown image preset ${JSON.stringify(input.image.preset)}.`)
  if (
    !validComposition(preset.fallback) ||
    typeof preset.sizes !== "string" ||
    preset.sizes === "" ||
    preset.sources?.some(
      (source) => typeof source.media !== "string" || !validComposition(source.composition)
    )
  )
    throw new Error(
      "Image presets require a valid fallback, sizes, and valid ordered media sources."
    )
  return preset
}
