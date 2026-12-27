import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { pathToFileURL } from "node:url"
import sharp from "sharp"
import { build } from "vite"
import { afterEach, beforeEach, expect, it } from "vitest"
import { resolveImagesConfig, validateImagesConfig } from "../config/images"
import type { ImagesConfig, PostImage } from "../images/types"
import { prepareImage } from "./image-pipeline"
import { createImageSession, createImagesPlugin } from "./image-session"
import { cropRaster, readRaster } from "./image-raster"

type Render = NonNullable<ImagesConfig["ferrisma"]>

let root: string
let source: Buffer
beforeEach(async () => {
  root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "ardo-ferrisma-")))
  source = await sharp({ create: { width: 96, height: 64, channels: 3, background: "red" } })
    .composite([
      {
        input: { create: { width: 48, height: 64, channels: 3, background: "blue" } },
        gravity: "east",
      },
    ])
    .withMetadata({ orientation: 6 })
    .jpeg()
    .toBuffer()
  await fs.writeFile(path.join(root, "shop.jpg"), source)
  await fs.writeFile(
    path.join(root, "entry.ts"),
    'import hero from "./shop.jpg?ardo-image"; export default hero'
  )
})

afterEach(async () => {
  await fs.rm(root, { recursive: true, force: true })
})

const reference: Render = async (bytes, { crop, widths, formats }) => {
  expect(formats).toStrictEqual(["webp"])
  const raster = await readRaster(Buffer.from(bytes))
  const variants = []
  for (const width of widths) {
    const { data, info } = await cropRaster(raster, crop)
      .resize({ width })
      .webp()
      .toBuffer({ resolveWithObject: true })
    variants.push({ width, height: info.height, format: "webp", data })
  }
  return { crop, variants }
}

async function buildImage(name: string, ferrisma?: Render): Promise<PostImage> {
  const outDir = path.join(root, name)
  await build({
    root,
    configFile: false,
    logLevel: "silent",
    plugins: [
      createImagesPlugin(createImageSession(), () => "/site/", {
        widths: [32],
        placeholder: true,
        ferrisma,
      }),
    ],
    build: {
      outDir,
      lib: { entry: path.join(root, "entry.ts"), formats: ["es"], fileName: () => "image.mjs" },
    },
  })
  const { default: image } = await import(
    /* @vite-ignore */ pathToFileURL(path.join(outDir, "image.mjs")).href
  )
  return image
}

it("builds with the pilot on and off without mixing caches, previews or fallbacks", async () => {
  const regular = await buildImage("regular")
  const pilot = await buildImage("pilot", reference)
  expect(regular.families[0].renditions[0].src).toMatch(/\.avif$/u)
  expect(pilot.fallback).toStrictEqual(regular.fallback)
  expect(pilot.fallback?.src).toMatch(/\.jpg$/u)
  expect(pilot.families[0].placeholder).toMatch(/^data:image\/webp/u)
  expect(pilot.families[0].type).toBe("image/webp")
  expect(pilot.families[0].renditions[0]).toMatchObject({ width: 32, height: 48 })
  const again = await buildImage("again")
  expect(again.families).toStrictEqual(regular.families)
})

function input(ferrisma: Render, src = "./shop.jpg") {
  return {
    root,
    sourceFile: path.join(root, "page.md"),
    base: "/",
    assets: new Map(),
    image: { src, alt: "Shop" },
    config: { widths: [32], ferrisma },
  }
}

it("keeps transparent PNG on sharp and never enlarges a tiny JPEG", async () => {
  const png = path.join(root, "sign.png")
  await sharp({ create: { width: 16, height: 16, channels: 4, background: "transparent" } })
    .png()
    .toFile(png)
  const prepared = await prepareImage(
    input(async () => {
      throw new Error("unexpected worker")
    }, "./sign.png")
  )
  expect(prepared.families[0].renditions[0].src).toMatch(/\.avif$/u)
  await sharp(source).resize(2, 1).jpeg().toFile(path.join(root, "tiny.jpg"))
  const tiny = await prepareImage(input(reference, "./tiny.jpg"))
  expect(tiny.families[0].renditions[0]).toMatchObject({ width: 2, height: 1 })
})

it("validates the adapter and stages both crops before publishing any asset", async () => {
  const errors: string[] = []
  validateImagesConfig({ ferrisma: true } as unknown as ImagesConfig, errors)
  const provider = {
    source() {
      throw new Error("unexpected provider")
    },
    url() {
      throw new Error("unexpected provider")
    },
  }
  validateImagesConfig({ ferrisma: reference, provider }, errors)
  expect(() => resolveImagesConfig({ ferrisma: reference }, { provider })).toThrow(
    /images.provider/u
  )
  expect(errors).toHaveLength(2)
  const overrides = [{}, { data: source }]
  const context = input(async (bytes, options) => {
    const result = await reference(bytes, options)
    Object.assign(result.variants[0], overrides.shift())
    return result
  })
  await expect(
    prepareImage({ ...context, image: { ...context.image, core: { x: 0.5, y: 0.5, size: 0.25 } } })
  ).rejects.toThrow(/bytes do not match/u)
  expect(context.assets.size).toBe(0)
  await expect(
    prepareImage(
      input(async () => {
        throw new Error("worker failed")
      })
    )
  ).rejects.toThrow(/shop.jpg.*worker failed/u)
})

it("rejects changed crops and missing renditions instead of falling back to sharp", async () => {
  await expect(
    prepareImage(
      input(async (_, { crop }) => ({
        crop: { ...crop, top: 1 },
        variants: [],
      }))
    )
  ).rejects.toThrow(/different crop/u)
  await expect(
    prepareImage(
      input(async (_, { crop }) => ({
        crop,
        variants: [],
      }))
    )
  ).rejects.toThrow(/rendition count/u)
})

const adapter = process.env.ARDO_FERRISMA_MODULE
it.skipIf(!adapter)(
  "compares sharp and a real cached Ferrisma worker on an oriented sRGB JPEG",
  async () => {
    const { renderResponsive } = await import(/* @vite-ignore */ pathToFileURL(adapter!).href)
    const cacheDir = path.join(root, "worker-cache")
    const hits: boolean[][] = []
    const worker: Render = async (bytes, request) => {
      const result = await renderResponsive(bytes, { ...request, cacheDir })
      hits.push(result.variants.map((item: { cached: boolean }) => item.cached))
      return result
    }
    const meta = await sharp(source).metadata()
    expect(meta.icc).toBeDefined()
    const metrics = []
    const decoded: Buffer[] = []
    for (const [label, render] of [
      ["sharp", reference],
      ["cold", worker],
      ["warm", worker],
    ] as const) {
      const start = performance.now()
      const image = await buildImage(label, render)
      const ms = performance.now() - start
      const { src, width, height } = image.families[0].renditions[0]
      expect([width, height]).toStrictEqual([32, 48])
      const data = await fs.readFile(path.join(root, label, src.slice("/site/".length)))
      const raw = await sharp(data).raw().toBuffer()
      decoded.push(raw)
      expect(raw[0]).toBeGreaterThan(220)
      expect(raw.at(-1)).toBeGreaterThan(220)
      const mae =
        raw.reduce((sum, value, i) => sum + Math.abs(value - decoded[0][i]), 0) / raw.length
      expect(mae).toBeLessThan(12)
      metrics.push({ label, ms, nodeRss: process.memoryUsage().rss, bytes: data.length, mae })
    }
    expect(decoded[2]).toStrictEqual(decoded[1])
    const crop = { left: 0, top: 0, width: 64, height: 96 }
    await worker(source, { crop, widths: [32, 48], formats: ["webp"] })
    const tiny = await sharp(source).resize(2, 1).jpeg().toBuffer()
    await worker(tiny, { crop: { ...crop, width: 2, height: 1 }, widths: [2], formats: ["webp"] })
    const modified = await sharp(source).flop().withMetadata({ orientation: 6 }).jpeg().toBuffer()
    await worker(modified, { crop, widths: [32], formats: ["webp"] })
    expect(hits).toStrictEqual([[false], [true], [true, false], [false], [false]])
    console.table(metrics)
  }
)
