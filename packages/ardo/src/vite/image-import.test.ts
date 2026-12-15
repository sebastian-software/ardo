import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { pathToFileURL } from "node:url"
import sharp from "sharp"
import { build, createServer, type Plugin } from "vite"
import { afterEach, beforeEach, expect, it } from "vitest"
import type { PostImage } from "../images/types"
import { imageTransformPlugin } from "./image-transform"
import { createImageSession, createImagesPlugin } from "./image-session"

let root: string
beforeEach(async () => {
  root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "ardo-image-import-")))
  await sharp({ create: { width: 128, height: 80, channels: 3, background: "red" } })
    .jpeg()
    .toFile(path.join(root, "hero.jpg"))
  await fs.writeFile(
    path.join(root, "route.tsx"),
    'import hero from "./hero.jpg?ardo-image"; export default hero'
  )
})

afterEach(async () => {
  await fs.rm(root, { recursive: true, force: true })
})

it("emits the configured crops, widths and previews for an imported image", async () => {
  await fs.writeFile(
    path.join(root, "hero.jpg.json"),
    JSON.stringify({
      preset: "hero",
      core: { x: 0.5, y: 0.5, size: 0.5 },
      margin: 0.1,
    })
  )
  const plugin = createImagesPlugin(createImageSession(), () => "/site/", {
    widths: [16, 32],
    placeholder: true,
    presets: { hero: { fallback: "16:10", sizes: "70vw" } },
  })
  const image = await buildRoute(plugin)
  expect(image.preset.sizes).toBe("70vw")
  expect(image.families.map((f) => f.composition)).toStrictEqual(["16:10", "4:3"])
  for (const family of image.families) {
    expect(family.placeholder).toMatch(/^data:image\/avif/u)
    expect(family.renditions.map((r) => r.width)).toStrictEqual([16, 32])
    for (const { src } of family.renditions) {
      expect(src).toMatch(/^\/site\/assets\/images\/.+\.avif$/u)
      await fs.access(path.join(root, "dist", src.slice("/site/".length)))
    }
  }
  expect(image.fallback?.src).toMatch(/\.jpg$/u)
  await fs.access(path.join(root, "dist", image.fallback!.src.slice("/site/".length)))
})

it("loads an unframed import locally in development even with a provider", async () => {
  const session = createImageSession()
  const plugin = createImagesPlugin(session, () => "/", {
    provider: {
      source() {
        throw new Error("unexpected provider")
      },
      url() {
        throw new Error("unexpected provider")
      },
    },
  })
  await fs.writeFile(path.join(root, "ui.js"), "export const ArdoImage = props => props")
  await fs.writeFile(
    path.join(root, "ordinary.tsx"),
    `
    import { ArdoImage } from "ardo/ui"
    import hero from "./hero.jpg"
    const jsx = (component, props) => component(props)
    export const url = hero
    export default <ArdoImage src={hero} />
  `
  )
  const server = await createServer({
    resolve: { alias: { "ardo/ui": path.join(root, "ui.js") } },
    oxc: { jsx: { runtime: "classic", pragma: "jsx" } },
    root,
    configFile: false,
    plugins: [imageTransformPlugin(), plugin],
    server: { middlewareMode: true, hmr: false },
    optimizeDeps: { noDiscovery: true },
  })
  try {
    const { default: image } = (await server.ssrLoadModule("/route.tsx")) as { default: PostImage }
    const ordinary = await server.ssrLoadModule("/ordinary.tsx")
    expect(ordinary.url).toBe("/hero.jpg")
    expect(ordinary.default.image).toStrictEqual(image)
    expect(image.families[0].composition).toBe("original")
    expect(session.assets.has(image.fallback!.src.slice(1))).toBe(true)
    const result = await server.transformRequest("/hero.jpg?ardo-image")
    expect(result?.code).toContain("renditions")
  } finally {
    await server.close()
  }
})

async function buildRoute(plugin: Plugin): Promise<PostImage> {
  await build({
    root,
    configFile: false,
    logLevel: "silent",
    plugins: [plugin],
    build: {
      lib: { entry: path.join(root, "route.tsx"), formats: ["es"], fileName: () => "route.mjs" },
    },
  })
  const { default: image } = (await import(
    /* @vite-ignore */ pathToFileURL(path.join(root, "dist/route.mjs")).href
  )) as { default: PostImage }
  return image
}

it("uses provider URLs and emits the original in production", async () => {
  const plugin = createImagesPlugin(createImageSession(), () => "/", {
    provider: {
      source: ({ sha256 }) => ({
        fileName: `images/${sha256}.jpg`,
        url: `https://cdn.example.com/${sha256}.jpg`,
      }),
      url: ({ source, kind }) => ({
        url: `${source}?kind=${kind}`,
        type: ({ fallback: "image/jpeg", rendition: "image/webp" } as const)[kind],
      }),
    },
  })
  const image = await buildRoute(plugin)
  expect(image.families[0].type).toBe("image/webp")
  expect(image.fallback?.src).toContain("?kind=fallback")
  const [original] = await fs.readdir(path.join(root, "dist/images"))
  expect(await fs.readFile(path.join(root, "dist/images", original))).toStrictEqual(
    await fs.readFile(path.join(root, "hero.jpg"))
  )
})

it("names the sidecar when it tries to replace the imported source", async () => {
  await fs.writeFile(path.join(root, "hero.jpg.json"), '{"src":"other.jpg"}')
  await expect(buildRoute(createImagesPlugin(createImageSession(), () => "/"))).rejects.toThrow(
    /hero\.jpg\.json.*Unknown image option "src"/u
  )
})
