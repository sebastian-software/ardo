import fs from "node:fs/promises"
import path from "node:path"
import type { ImagesConfig, PostImageInput } from "../images/types"
import { prepareImage } from "./image-pipeline"
import type { ImageSession } from "./image-session"
import { resolveLocalImageFile } from "./image-source"

type ImageMetadata = Pick<PostImageInput, "preset" | "core" | "frame" | "margin">

async function readMetadata(file: string, root: string): Promise<ImageMetadata> {
  const src = encodeURIComponent(path.basename(file))
  let contents: string
  try {
    const local = await resolveLocalImageFile({ image: { src }, sourceFile: file, root })
    contents = await fs.readFile(local, "utf8")
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return {}
    throw error
  }
  const value: unknown = JSON.parse(contents)
  if (value == null || typeof value !== "object" || Array.isArray(value))
    throw new Error("Expected an object with optional preset, core, frame and margin.")
  for (const key of Object.keys(value))
    if (!["preset", "core", "frame", "margin"].includes(key))
      throw new Error(`Unknown image option ${JSON.stringify(key)}.`)
  const metadata = value as ImageMetadata
  if (metadata.preset !== undefined && typeof metadata.preset !== "string")
    throw new TypeError("Image preset must be a string.")
  if (metadata.margin !== undefined && metadata.core == null && metadata.frame == null)
    throw new Error("Image margin requires core or frame.")
  return metadata
}

export async function loadImageImport(input: {
  file: string
  root: string
  base: string
  config?: ImagesConfig
  session: ImageSession
  watch: (file: string) => void
}): Promise<string> {
  const { file, root, session } = input
  const sidecar = `${file}.json`
  input.watch(file)
  input.watch(sidecar)
  let metadata: ImageMetadata
  try {
    metadata = await readMetadata(sidecar, root)
  } catch (error) {
    throw new Error(`[ardo] ${sidecar}: ${String(error)}`, { cause: error })
  }
  const image = await prepareImage({
    image: { ...metadata, src: encodeURIComponent(path.basename(file)), alt: "" },
    sourceFile: file,
    root,
    base: input.base,
    config: input.config,
    assets: session.assets,
    assetFolder: "images",
    dependencies: session.dependencies,
  })
  return `export default ${JSON.stringify(image)}`
}
