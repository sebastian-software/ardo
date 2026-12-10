import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { afterEach, expect, it, vi } from "vitest"

import type * as LlmsLinks from "./llms-links"
import type * as LlmsMdxStrip from "./llms-mdx-strip"

import { resolveConfig } from "../config"
import { createLlmsTextAssets } from "./llms-text"
import { createRouteManifestOptions, scanRouteManifest } from "./route-manifest"

const { resolveLlmsContentLinks, stripMdxSyntaxOutsideCodeFences } = vi.hoisted(() => ({
  resolveLlmsContentLinks: vi.fn<typeof LlmsLinks.resolveLlmsContentLinks>(),
  stripMdxSyntaxOutsideCodeFences: vi.fn<typeof LlmsMdxStrip.stripMdxSyntaxOutsideCodeFences>(),
}))

vi.mock("./llms-links", async (importOriginal) => {
  const actual = await importOriginal<typeof LlmsLinks>()
  resolveLlmsContentLinks.mockImplementation(actual.resolveLlmsContentLinks)
  return { ...actual, resolveLlmsContentLinks }
})

vi.mock("./llms-mdx-strip", async (importOriginal) => {
  const actual = await importOriginal<typeof LlmsMdxStrip>()
  stripMdxSyntaxOutsideCodeFences.mockImplementation(actual.stripMdxSyntaxOutsideCodeFences)
  return { ...actual, stripMdxSyntaxOutsideCodeFences }
})

const roots: string[] = []

afterEach(async () => {
  for (const root of roots.splice(0)) await fs.rm(root, { recursive: true, force: true })
})

it("strips each page once and builds one link map per locale for versioned output", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "ardo-llms-pages-"))
  roots.push(root)
  const routesDir = path.join(root, "app/routes")
  for (const locale of ["en", "de"]) {
    await fs.mkdir(path.join(routesDir, locale, "guide"), { recursive: true })
    for (const [page, other] of [
      ["a", "b"],
      ["b", "a"],
    ])
      await fs.writeFile(
        path.join(routesDir, locale, "guide", `${page}.md`),
        `---\ntitle: ${page}\n---\n\n[Other](/guide/${other})\n`
      )
  }
  const config = resolveConfig(
    {
      title: "Docs",
      siteUrl: "https://example.test",
      i18n: { defaultLocale: "en", locales: [{ id: "en" }, { id: "de" }] },
      versioning: { current: "v2", versions: [{ id: "v2", path: "/v2/" }], directories: ["guide"] },
    },
    root
  )
  const manifest = await scanRouteManifest(routesDir, createRouteManifestOptions(config))

  const assets = createLlmsTextAssets(manifest, config)

  expect(assets.map((asset) => asset.fileName)).toContain("v2/llms-full.txt")
  expect(stripMdxSyntaxOutsideCodeFences).toHaveBeenCalledTimes(4)
  // One pass for llms-full.txt and the page files, one for the versioned llms-full.txt.
  expect(resolveLlmsContentLinks).toHaveBeenCalledTimes(8)
  const hrefs = (locale: string) => [
    ...new Set(
      resolveLlmsContentLinks.mock.calls
        .filter(([, entry]) => entry.publicPath.includes(`/${locale}/`))
        .map(([, entry]) => entry.routeHrefs)
    ),
  ]
  // Each of the two renderers builds one map per locale, not one per page.
  expect(hrefs("en")).toHaveLength(2)
  expect(hrefs("de")).toHaveLength(2)
  expect(hrefs("de")[0]?.get("/guide/a")).toBe("/v2/de/guide/a")
})
