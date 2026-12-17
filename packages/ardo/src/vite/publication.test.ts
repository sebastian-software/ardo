import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import sharp from "sharp"
import { afterEach, describe, expect, it, vi } from "vitest"
import { resolveConfig } from "../config"
import type { PublicationConfig } from "../publication/types"
import { normalizePath } from "./path-utils"
import { calculateImageCrop, preparePostImage } from "./post-images"
import { readPostFiles } from "./post-metadata"
import { preparePublication } from "./publication"
import { refreshPublication, type PublicationBuilder } from "./publication-materialize"

const roots: string[] = []
afterEach(async () => {
  vi.useRealTimers()
  for (const root of roots.splice(0)) await fs.rm(root, { recursive: true, force: true })
})

async function project() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "ardo-publication-"))
  roots.push(root)
  await fs.mkdir(path.join(root, "posts"))
  const options: PublicationConfig = {
    from: "posts",
    authors: {
      alex: { name: "Alex", title: "Engineer", did: "did:plc:alex" },
      sam: { name: "Sam" },
    },
  }
  const config = resolveConfig(
    { title: "Example", siteUrl: "https://example.test", base: "/project/" },
    root
  )
  const routesDir = path.join(root, "app/routes")
  const write = (
    name: string,
    metadata = "",
    body = "A complete article with **readable prose**."
  ) =>
    fs.writeFile(
      path.join(root, "posts", `${name}.mdx`),
      `---\nid: ${name}\ntitle: ${name}\npublishedAt: 2026-01-02T10:00:00Z\nauthors: [alex, sam]\n${metadata}---\n${body}\n`
    )
  return { root, options, config, routesDir, write }
}

function routeOgImage(
  routes: Array<{ sourceFile?: string; content: string }>,
  sourceFile: string
): string | undefined {
  const route = routes.find((entry) => entry.sourceFile === sourceFile)
  return /^ogImage: (.+)$/mu.exec(route?.content ?? "")?.[1]
}

describe("publication lifecycle and portable output", () => {
  it("emits full Atom/RSS content in chronological order, excluding drafts and scheduled posts everywhere", async () => {
    const p = await project()
    await p.write("first")
    await p.write("newer", "updatedAt: 2026-03-04T10:00:00Z\npath: /news/stable-address\n")
    await p.write("draft", "draft: true\n", "Draft secret")
    await p.write("scheduled", "", "Scheduled secret")
    const scheduled = path.join(p.root, "posts/scheduled.mdx")
    const scheduledSource = await fs.readFile(scheduled, "utf8")
    await fs.writeFile(scheduled, scheduledSource.replace("2026-01-02", "2099-01-02"))
    const result = await preparePublication({ ...p, now: new Date("2026-05-01") })
    expect(result.publication.posts.map((post) => post.id)).toStrictEqual(["first", "newer"])
    expect(result.publication.posts[1].url).toBe(
      "https://example.test/project/news/stable-address/"
    )
    expect(result.publication.posts[0].authors.map((author) => author.name)).toStrictEqual([
      "Alex",
      "Sam",
    ])
    expect(result.routes).toHaveLength(3)
    for (const feed of result.feeds) {
      expect(feed.source).toContain("&lt;strong&gt;readable prose&lt;/strong&gt;")
      expect(feed.source).toContain("Alex")
      expect(feed.source).toContain("Sam")
      expect(feed.source).not.toContain("secret")
      expect(feed.source).toContain("urn:ardo:post:newer")
    }
    expect(result.routes[0].content).toContain("_ardoPost:")
    expect(result.routes[0].sourceFile).toBe(path.join(p.root, "posts/first.mdx"))
  })

  it("orders posts with a fixed locale, independent of the build machine", async () => {
    const p = await project()
    await p.write("beta")
    await p.write("alpha")
    const compare = vi.spyOn(String.prototype, "localeCompare")
    const result = await preparePublication({ ...p, now: new Date("2026-05-01") })
    expect(result.publication.posts.map((post) => post.id)).toStrictEqual(["alpha", "beta"])
    const postCalls = compare.mock.calls.filter((_, index) =>
      ["alpha", "beta"].includes(String(compare.mock.contexts[index]))
    )
    expect(postCalls).not.toHaveLength(0)
    for (const args of postCalls) expect(args[1]).toBe("en")
    compare.mockRestore()
  })

  it("reads post files with a fixed locale, independent of the build machine", async () => {
    const p = await project()
    await p.write("zeta")
    await p.write("Äther")
    const compare = vi.spyOn(String.prototype, "localeCompare")
    const files = await readPostFiles(path.join(p.root, "posts"))
    expect(files.map((file) => path.basename(file))).toStrictEqual(["Äther.mdx", "zeta.mdx"])
    expect(compare).toHaveBeenCalled()
    for (const args of compare.mock.calls) expect(args[1]).toBe("en")
    compare.mockRestore()
  })

  it("keeps identity when a source/path is renamed, and rejects duplicate IDs", async () => {
    const p = await project()
    await p.write("first", "path: /news/a\n")
    const initial = await preparePublication(p)
    const source = path.join(p.root, "posts/first.mdx")
    const originalSource = await fs.readFile(source, "utf8")
    await fs.writeFile(source, originalSource.replace("/news/a", "/news/b"))
    await fs.rename(source, path.join(p.root, "posts/renamed.mdx"))
    const renamed = await preparePublication(p)
    expect(initial.feeds[0].source).toContain("urn:ardo:post:first")
    expect(renamed.feeds[0].source).toContain("urn:ardo:post:first")
    await fs.copyFile(path.join(p.root, "posts/renamed.mdx"), path.join(p.root, "posts/copy.mdx"))
    await expect(preparePublication(p)).rejects.toThrow("Duplicate post id")
  })

  it("requires an explicit complete portable article for MDX components", async () => {
    const p = await project()
    await p.write("interactive", "", "Before.\n\n<Counter />\n\nAfter.")
    await expect(preparePublication(p)).rejects.toThrow("needs feedContent")
    await p.write(
      "interactive",
      "feedContent: |\n  Before. A static description of the counter. After.\n",
      "Before.\n\n<Counter />\n\nAfter."
    )
    const result = await preparePublication(p)
    expect(result.feeds[0].source).toContain("A static description of the counter")
    expect(result.routes[0].content).toContain("<Counter />")
  })

  it("keeps configured Markdown syntax, local anchors, and linked images intact in feeds", async () => {
    const p = await project()
    await sharp({ create: { width: 80, height: 60, channels: 3, background: "olive" } })
      .png()
      .toFile(path.join(p.root, "posts/photo.png"))
    p.config.markdown.headingAttributes = true
    await p.write(
      "references",
      "",
      "## A 🌱 heading {#custom}\n\n[Jump](#custom)\n\n[![Scene](./photo.png)](/guide/start)"
    )
    const result = await preparePublication(p)
    const feed = result.feeds[0].source
    expect(feed).toContain("https://example.test/project/news/references/#custom")
    expect(feed).toContain("id=&quot;custom&quot;")
    expect(feed).not.toContain("{#custom}")
    expect(feed).toContain("https://example.test/project/guide/start/")
    expect(feed).toContain("https://example.test/project/assets/posts/")
    expect(feed).not.toContain("./photo.png")
  })

  it("prepares colocated cover and inline images with absolute feed URLs", async () => {
    const p = await project()
    await sharp({ create: { width: 1200, height: 800, channels: 3, background: "#e64136" } })
      .png()
      .toFile(path.join(p.root, "posts/photo.png"))
    await p.write(
      "photo",
      "coverImage:\n  src: ./photo.png\n  alt: A red scene\n  core: { x: 0.8, y: 0.5, size: 0.2 }\nimages:\n  ./photo.png:\n    frame: { x: 0.4, y: 0.2, width: 0.5, height: 0.6 }\n",
      "![Scene](./photo.png)\n\n[Docs](/guide/setup)"
    )
    p.config = resolveConfig(
      {
        title: "Example",
        siteUrl: "https://example.test",
        base: "/project/",
        versioning: {
          current: "v2",
          versions: [{ id: "v2", path: "/v2/" }],
          directories: ["guide"],
        },
      },
      p.root
    )
    const result = await preparePublication(p)
    expect(
      result.publication.posts[0].coverImage?.families.map((family) => family.composition)
    ).toStrictEqual(["16:10", "4:3"])
    expect(result.assets.size).toBeGreaterThan(0)
    expect(result.feeds[0].source).toContain("https://example.test/project/assets/posts/")
    expect(result.feeds[0].source).toContain("https://example.test/project/v2/guide/setup/")
    const rendition = result.publication.posts[0].images["./photo.png"].families[0].renditions[0]
    const bytes = result.assets.get(rendition.src.slice("/project/".length))!.source
    expect(await sharp(bytes).metadata()).toMatchObject({
      format: "heif",
      compression: "av1",
      width: rendition.width,
      height: rendition.height,
    })
  })

  it.each([
    ["an inline image", "", "![Diagram](./active.svg)"],
    ["a cover image", "coverImage:\n  src: ./active.svg\n  alt: Diagram\n", "Plain prose."],
  ])("rejects an SVG that can run script as %s of a .md post", async (_, metadata, body) => {
    const p = await project()
    await fs.writeFile(
      path.join(p.root, "posts/active.svg"),
      '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="3"><script>alert(1)</script></svg>'
    )
    const post = (format: string) =>
      `---\nid: ${format}\ntitle: ${format}\npublishedAt: 2026-01-02T10:00:00Z\nauthors: [alex]\n${metadata}---\n${body}\n`
    await fs.writeFile(path.join(p.root, "posts/untrusted.md"), post("untrusted"))
    await expect(preparePublication(p)).rejects.toThrow(
      /untrusted\.md: .*SVG images in \.md routes must not be able to run script/su
    )

    await fs.rm(path.join(p.root, "posts/untrusted.md"))
    await fs.writeFile(path.join(p.root, "posts/trusted.mdx"), post("trusted"))
    const result = await preparePublication(p)
    expect([...result.assets.keys()].some((name) => name.endsWith(".svg"))).toBe(true)
  })

  it("trusts SVGs in public/ for .md posts", async () => {
    const p = await project()
    await fs.mkdir(path.join(p.root, "public"))
    await fs.writeFile(
      path.join(p.root, "public/logo.svg"),
      '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="3"><foreignObject/></svg>'
    )
    await fs.writeFile(
      path.join(p.root, "posts/logo.md"),
      "---\nid: logo\ntitle: Logo\npublishedAt: 2026-01-02T10:00:00Z\nauthors: [alex]\ncoverImage:\n  src: /logo.svg\n  alt: Logo\n---\n![Logo](/logo.svg)\n"
    )
    const result = await preparePublication(p)
    const [post] = result.publication.posts
    expect(post.coverImage?.families[0].renditions[0].src).toMatch(/\.svg$/u)
    expect(post.images["/logo.svg"]).toBeDefined()
  })

  it("prefers an authored ogImage to the cover and publishes a colocated one unchanged", async () => {
    const p = await project()
    await sharp({ create: { width: 1200, height: 800, channels: 3, background: "#e64136" } })
      .png()
      .toFile(path.join(p.root, "posts/photo.png"))
    await sharp({ create: { width: 1200, height: 630, channels: 3, background: "navy" } })
      .jpeg()
      .withExif({ IFD0: { Copyright: "Private" } })
      .toFile(path.join(p.root, "posts/social.jpg"))
    const cover = "coverImage:\n  src: ./photo.png\n  alt: A red scene\n"
    await p.write("cover", cover)
    await p.write("local", `${cover}ogImage: ./social.jpg\n`)
    await p.write("remote", `${cover}ogImage: https://cdn.example.test/card.png\n`)
    const result = await preparePublication(p)
    const ogImage = (id: string) =>
      routeOgImage(result.routes, path.join(p.root, `posts/${id}.mdx`))
    const coverPost = result.publication.posts.find((post) => post.id === "cover")
    expect(ogImage("cover")).toBe(coverPost?.coverImage?.fallback?.src)
    expect(ogImage("remote")).toBe("https://cdn.example.test/card.png")
    const local = ogImage("local")!
    expect(local).toMatch(/^\/project\/assets\/posts\/[\da-f]{20}\.jpg$/u)
    const bytes = result.assets.get(local.slice("/project/".length))!.source
    const metadata = await sharp(bytes).metadata()
    expect(metadata).toMatchObject({ format: "jpeg", width: 1200, height: 630 })
    expect(metadata.exif).toBeUndefined()
  })

  it("rejects a colocated ogImage that social platforms may not accept", async () => {
    const p = await project()
    await sharp({ create: { width: 1200, height: 630, channels: 3, background: "navy" } })
      .webp()
      .toFile(path.join(p.root, "posts/social.webp"))
    await p.write("local", "ogImage: ./social.webp\n")
    await expect(preparePublication(p)).rejects.toThrow("Share images must be JPEG or PNG")
  })

  it("rejects versioned publication routes and traversal outside the generated subtree", async () => {
    const p = await project()
    await p.write("bad", "path: /news/../guide/escape\n")
    await expect(preparePublication(p)).rejects.toThrow("Post path must")
    p.config = resolveConfig(
      {
        title: "Example",
        siteUrl: "https://example.test",
        versioning: { current: "v2", versions: [{ id: "v2", path: "/v2/" }] },
      },
      p.root
    )
    await expect(preparePublication(p)).rejects.toThrow("must be unversioned")
  })

  it("keeps a localized publication under its locale without adding a version", async () => {
    const p = await project()
    await fs.mkdir(path.join(p.root, "posts/de"))
    await p.write("first")
    await fs.rename(path.join(p.root, "posts/first.mdx"), path.join(p.root, "posts/de/first.mdx"))
    p.config = resolveConfig(
      {
        title: "Example",
        siteUrl: "https://example.test",
        base: "/project/",
        i18n: { defaultLocale: "de", locales: [{ id: "de" }] },
        versioning: {
          current: "v2",
          versions: [{ id: "v2", path: "/v2/" }],
          directories: ["guide"],
        },
      },
      p.root
    )
    const result = await preparePublication({ ...p, localeId: "de" })
    expect(result.publication.posts[0].url).toBe("https://example.test/project/de/news/first/")
    expect(result.publication.posts[0].path).toBe("/de/news/first")
    expect(result.feeds[0].fileName).toBe("de/news/atom.xml")
    expect(normalizePath(result.routes[0].filePath)).toContain(
      "/app/routes/de/news/first/index.mdx"
    )
  })
})

async function builder(buildTime?: string) {
  const p = await project()
  await p.write("early")
  await p.write("scheduled", "", "Scheduled body")
  const file = path.join(p.root, "posts/scheduled.mdx")
  const source = await fs.readFile(file, "utf8")
  await fs.writeFile(file, source.replace("2026-01-02", "2026-06-01"))
  const resolved = resolveConfig(
    { title: "Example", siteUrl: "https://example.test", base: "/project/", buildTime },
    p.root
  )
  const state: PublicationBuilder = {
    options: p.options,
    site: { resolvedConfig: resolved, routesDir: p.routesDir },
    prepared: [],
    publications: {},
    sources: new Map(),
    posts: new Map(),
    queue: Promise.resolve(),
  }
  const ids = () => state.publications.default.posts.map((post) => post.id).sort()
  return { state, ids }
}

describe("publication build moment", () => {
  it("keeps visibility on the pinned moment while the system time advances", async () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(new Date("2026-05-01T00:00:00Z"))
    const { state, ids } = await builder("2026-05-01T00:00:00Z")
    await refreshPublication(state)
    expect(ids()).toStrictEqual(["early"])
    vi.setSystemTime(new Date("2026-07-01T00:00:00Z"))
    await refreshPublication(state)
    expect(ids()).toStrictEqual(["early"])
  })

  it("publishes a scheduled post on the second refresh without a pinned moment", async () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(new Date("2026-05-01T00:00:00Z"))
    const { state, ids } = await builder()
    await refreshPublication(state)
    expect(ids()).toStrictEqual(["early"])
    vi.setSystemTime(new Date("2026-07-01T00:00:00Z"))
    await refreshPublication(state)
    expect(ids()).toStrictEqual(["early", "scheduled"])
  })
})

describe("image framing", () => {
  it("uses displayed dimensions after EXIF orientation", async () => {
    const p = await project()
    const file = path.join(p.root, "posts/portrait.jpg")
    await sharp({ create: { width: 120, height: 80, channels: 3, background: "red" } })
      .jpeg()
      .withMetadata({ orientation: 6 })
      .toFile(file)
    const image = await preparePostImage({
      image: { src: "./portrait.jpg", alt: "Portrait" },
      sourceFile: path.join(p.root, "posts/a.md"),
      root: p.root,
      base: "/",
      assets: new Map(),
    })
    expect(image.families[0].renditions[0]).toMatchObject({ width: 80, height: 120 })
  })
  it("frames tightly around A, adds soft margin, and shifts inside the source", () => {
    const crop = calculateImageCrop({
      width: 1600,
      height: 1000,
      ratio: [8, 5],
      core: { x: 0.9, y: 0.5, size: 0.2 },
      margin: 0.15,
    })
    expect(crop.width).toBeLessThan(500)
    expect(crop.left + crop.width).toBeLessThanOrEqual(1600)
    expect(crop.left).toBeLessThanOrEqual(1340)
    expect(crop.left + crop.width).toBeGreaterThanOrEqual(1540)
    expect(crop.width / crop.height).toBe(1.6)
  })

  it("lets B set the composition but never cut into A, even when they are disjoint", () => {
    const crop = calculateImageCrop({
      width: 1600,
      height: 1000,
      ratio: [4, 3],
      core: { x: 0.8, y: 0.5, size: 0.2 },
      frame: { x: 0, y: 0, width: 0.2, height: 0.2 },
    })
    expect(crop.left).toBeLessThanOrEqual(1180)
    expect(crop.left + crop.width).toBeGreaterThanOrEqual(1380)
    expect(crop.top).toBeLessThanOrEqual(400)
    expect(crop.top + crop.height).toBeGreaterThanOrEqual(600)
  })

  it("reduces unavailable margin, while an impossible A is a hard error", () => {
    expect(() =>
      calculateImageCrop({
        width: 800,
        height: 1200,
        ratio: [8, 5],
        core: { x: 0.5, y: 0.5, size: 0.75 },
      })
    ).toThrow("Cannot preserve")
    expect(
      calculateImageCrop({
        width: 800,
        height: 1200,
        ratio: [4, 3],
        core: { x: 0.5, y: 0.5, size: 0.75 },
        margin: 0.4,
      })
    ).toMatchObject({ width: 800, height: 600 })
  })

  it("preserves unframed composition without upscaling and regenerates after original changes", async () => {
    const p = await project()
    const file = path.join(p.root, "posts/small.png")
    const create = (background: string) =>
      sharp({ create: { width: 120, height: 80, channels: 3, background } })
        .png()
        .toFile(file)
    await create("red")
    const assets = new Map()
    const input = {
      image: { src: "./small.png", alt: "Small" },
      sourceFile: path.join(p.root, "posts/a.md"),
      root: p.root,
      base: "/project/",
      assets,
    }
    const first = await preparePostImage(input)
    expect(first.families).toHaveLength(1)
    expect(first.families[0]).toMatchObject({
      composition: "original",
      renditions: [{ width: 120, height: 80 }],
    })
    await create("blue")
    const second = await preparePostImage(input)
    expect(second.families[0].renditions[0].src).not.toBe(first.families[0].renditions[0].src)
  })
})
