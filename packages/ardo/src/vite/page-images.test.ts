import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import type { Plugin } from "vite"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { resolveConfig } from "../config"
import { createImageSession } from "./image-session"
import { createMdxPlugin } from "./mdx-plugin"
import { pageImagesContext } from "./page-images"

let root: string

beforeEach(async () => {
  root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "ardo-page-images-")))
  await fs.mkdir(path.join(root, "app/routes"), { recursive: true })
  await fs.writeFile(
    path.join(root, "app/routes/photo.svg"),
    '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="3"></svg>'
  )
})

afterEach(async () => {
  await fs.rm(root, { force: true, recursive: true })
})

describe("pageImagesContext", () => {
  it("watches only the images the compiled page reads", async () => {
    const session = createImageSession()
    const routesDir = path.join(root, "app/routes")
    const state = { resolvedConfig: resolveConfig({ title: "Images" }, root), routesDir }
    const plugin = createMdxPlugin(undefined, (file) =>
      pageImagesContext({ state, file, options: {}, session, content: [] })
    )
    const image = path.join(routesDir, "photo.svg")

    const photo = await transform(plugin, "# Photo\n\n![A photo](./photo.svg)", "photo.md")
    const plain = await transform(plugin, "# Plain", "plain.md")

    expect(photo.watched).toStrictEqual([image])
    expect(photo.code).toContain("_ardoImages")
    expect(plain.watched).toStrictEqual([])
    expect([...session.dependencies]).toStrictEqual([image])
    expect(session.assets.size).toBe(1)
  })
})

async function transform(
  plugin: Plugin,
  source: string,
  name: string
): Promise<{ code: string; watched: string[] }> {
  const hook = typeof plugin.transform === "function" ? plugin.transform : plugin.transform?.handler
  if (hook == null) throw new Error("The Ferromark plugin has no transform hook.")
  const watched: string[] = []
  const context = { addWatchFile: (file: string) => watched.push(file) }
  const result = (await Reflect.apply(hook, context, [
    source,
    path.join(root, "app/routes", name),
  ])) as { code: string }
  return { code: result.code, watched }
}
