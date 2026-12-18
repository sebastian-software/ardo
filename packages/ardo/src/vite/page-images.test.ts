import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import type { Plugin } from "vite"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { resolveConfig } from "../config"
import { materializeContentSources } from "./content-sources"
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
  it("ships relative originals without opting public or external URLs into processing", async () => {
    const session = createImageSession()
    const routesDir = path.join(root, "app/routes")
    const state = {
      resolvedConfig: resolveConfig({ title: "Images", base: "/docs/" }, root),
      routesDir,
    }
    const plugin = createMdxPlugin(undefined, (file) =>
      pageImagesContext({ state, file, session, content: [] })
    )
    const page = await transform(
      plugin,
      "![A](./photo.svg)\n\n![B](/public.png)\n\n![C](https://example.test/a.jpg)",
      "index.md"
    )
    expect(page.code).toContain("/docs/assets/images/")
    expect(page.watched).toStrictEqual([path.join(routesDir, "photo.svg")])
    expect([...session.assets.values()][0].source).toStrictEqual(
      await fs.readFile(path.join(routesDir, "photo.svg"))
    )
    await expect(
      transform(plugin, "---\ntitle: Grüße\n---\n\n🌲\n![Photo](./missing.png)", "pictures.md")
    ).rejects.toMatchObject({
      loc: { file: path.join(routesDir, "pictures.md"), line: 6, column: 0 },
    })
    await expect(
      transform(plugin, '# Album\n\n<Image src="./missing.png" />', "album.mdx")
    ).rejects.toMatchObject({
      loc: { file: path.join(routesDir, "album.mdx"), line: 3, column: 7 },
    })
  })

  it("preserves SVG fragments and queries without duplicating or watching suffixed files", async () => {
    const session = createImageSession()
    const routesDir = path.join(root, "app/routes")
    const state = { resolvedConfig: resolveConfig({ title: "Images" }, root), routesDir }
    const plugin = createMdxPlugin(undefined, (file) =>
      pageImagesContext({ state, file, session, content: [] })
    )

    const page = await transform(
      plugin,
      '![Front](./photo.svg#front)\n\n<Image src="./photo.svg?cache=1#back" alt="Back" />',
      "photos.mdx"
    )

    const [asset] = session.assets.keys()
    expect(page.code).toContain(`/${asset}#front`)
    expect(page.code).toContain(`/${asset}?cache=1#back`)
    expect(page.watched).toStrictEqual([path.join(routesDir, "photo.svg")])
    expect(session.assets.size).toBe(1)
  })

  it("reports canonical coordinates when materialized frontmatter shifts the image", async () => {
    const routesDir = path.join(root, "app/routes")
    const canonical = path.join(root, "content/start.md")
    await fs.mkdir(path.dirname(canonical), { recursive: true })
    await fs.writeFile(canonical, "---\ntitle: Grüße\n---\n\n![Scene](./missing.png)\n")
    const content = [
      { from: "content", to: "intro", frontmatter: () => ({ description: "Generated." }) },
    ]
    await materializeContentSources({ root, routesDir, sources: content })
    const state = { resolvedConfig: resolveConfig({ title: "Images" }, root), routesDir }
    const session = createImageSession()
    const plugin = createMdxPlugin(undefined, (file) =>
      pageImagesContext({ state, file, session, content })
    )
    const name = "intro/start.md"
    const materialized = await fs.readFile(path.join(routesDir, name), "utf8")

    await expect(transform(plugin, materialized, name)).rejects.toMatchObject({
      loc: { file: canonical, line: 5, column: 0 },
      message: expect.stringContaining("Cannot prepare image ./missing.png"),
    })
  })

  it("rejects an SVG that can run script in a .md route but trusts .mdx routes", async () => {
    const session = createImageSession()
    const routesDir = path.join(root, "app/routes")
    await fs.writeFile(
      path.join(routesDir, "active.svg"),
      '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="3" onload="alert(1)"></svg>'
    )
    const state = { resolvedConfig: resolveConfig({ title: "Images" }, root), routesDir }
    const plugin = createMdxPlugin(undefined, (file) =>
      pageImagesContext({ state, file, session, content: [] })
    )

    await expect(
      transform(plugin, "# Diagram\n\nIntro\n\n![Diagram](./active.svg)", "diagram.md")
    ).rejects.toMatchObject({
      loc: { file: path.join(routesDir, "diagram.md"), line: 5, column: 0 },
      message: expect.stringContaining("onload event handler"),
    })
    expect(session.assets.size).toBe(0)

    const trusted = await transform(plugin, "# Diagram\n\n![Diagram](./active.svg)", "diagram.mdx")
    expect(trusted.code).toContain("/assets/images/")
    expect(session.assets.size).toBe(1)
  })

  it("trusts SVGs in public/ even when a .md route processes them", async () => {
    const session = createImageSession()
    const routesDir = path.join(root, "app/routes")
    const active =
      '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="3"><foreignObject/></svg>'
    await fs.mkdir(path.join(root, "public"), { recursive: true })
    await fs.writeFile(path.join(root, "public/logo.svg"), active)
    await fs.writeFile(path.join(routesDir, "local.svg"), active)
    const state = { resolvedConfig: resolveConfig({ title: "Images" }, root), routesDir }
    const plugin = createMdxPlugin(undefined, (file) =>
      pageImagesContext({ state, file, options: {}, session, content: [] })
    )

    const page = await transform(plugin, "# Logo\n\n![Logo](/logo.svg)", "logo.md")
    expect(page.code).toContain("/assets/images/")
    await expect(transform(plugin, "# Local\n\n![Local](./local.svg)", "local.md")).rejects.toThrow(
      "<foreignObject> element"
    )
  })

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
