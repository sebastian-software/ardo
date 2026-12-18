import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { expect, it } from "vitest"

import { resolveConfig } from "../config"
import {
  type ArdoVirtualModuleState,
  loadVirtualModule,
  RESOLVED_IDS,
  resolveVirtualModuleId,
  VIRTUAL_SEARCH_ID,
} from "./virtual-modules"

it("emits a distinct lazy search resource for each language and keeps browser records local", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "ardo-local-search-"))
  const routesDir = path.join(root, "app/routes")
  try {
    for (const [locale, title] of [
      ["en", "Getting started"],
      ["de", "Erste Schritte"],
    ]) {
      const dir = path.join(routesDir, locale, "guide")
      await fs.mkdir(dir, { recursive: true })
      await fs.writeFile(
        path.join(dir, "start.mdx"),
        `---\ntitle: ${title}\n---\n\nInstall Ardo 🦉 today.`
      )
    }
    const state = {
      command: "build" as const,
      routesDir,
      resolvedConfig: resolveConfig(
        { title: "Docs", i18n: { defaultLocale: "en", locales: [{ id: "en" }, { id: "de" }] } },
        root
      ),
    }
    const loaders = await loadVirtualModule("\0virtual:ardo/search-loaders", state)
    expect(loaders).toContain('"de": () => import("virtual:ardo/search-headings?locale=de")')
    expect(loaders).toContain('"en": () => import("virtual:ardo/search-headings?locale=en")')
    const headings = await loadVirtualModule(
      resolveVirtualModuleId("virtual:ardo/search-headings?locale=de")!,
      state
    )
    expect(headings).toContain("Erste Schritte")
    expect(headings).toContain('import("virtual:ardo/search-text?locale=de&shard=0")')
    expect(headings).not.toContain("Install Ardo")
    expect(headings).not.toContain("Getting started")
    const text = await loadVirtualModule(
      resolveVirtualModuleId("virtual:ardo/search-text?locale=de&shard=0")!,
      state
    )
    expect(text).toContain("Install Ardo")
    expect(text).not.toContain("Getting started")
    const id = resolveVirtualModuleId(`${VIRTUAL_SEARCH_ID}?locale=de`)
    expect(id).toBe(`${RESOLVED_IDS[VIRTUAL_SEARCH_ID]}?locale=de`)
    const code = await loadVirtualModule(id!, state)
    const moduleUrl = `data:text/javascript;base64,${Buffer.from(code!).toString("base64")}`
    const { default: records } = await import(/* @vite-ignore */ moduleUrl)
    expect(code!.split("Install Ardo")).toHaveLength(2)
    expect(records).toHaveLength(1)
    expect(records[0]).toMatchObject({
      path: "/de/guide/start",
      title: "Erste Schritte",
      section: "Guide",
      content: expect.stringContaining("Install Ardo 🦉 today."),
      excerpt: "Install Ardo 🦉 today.",
    })
    expect(records[0]).not.toHaveProperty("publicPath")
    expect(code).not.toContain("Getting started")
  } finally {
    await fs.rm(root, { recursive: true, force: true })
  }
})

it("keeps development text shards on the headings they were listed with", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "ardo-dev-search-"))
  const routesDir = path.join(root, "app/routes")
  const page = path.join(routesDir, "guide.md")
  try {
    await fs.mkdir(routesDir, { recursive: true })
    await fs.writeFile(page, "# Guide\n\n## Install\n\nRun the installer.\n")
    const state: ArdoVirtualModuleState = {
      command: "serve",
      routesDir,
      resolvedConfig: resolveConfig({ title: "Docs" }, root),
    }
    const headings = await loadVirtualModule("\0virtual:ardo/search-headings", state)
    const shardId = /import\("(virtual:ardo\/search-text\?shard=0&generation=[^"]+)"\)/u.exec(
      headings!
    )![1]

    // A new heading moves every later record before the shard is requested.
    await fs.writeFile(page, "# Guide\n\n## Setup\n\nFirst.\n\n## Install\n\nRun the installer.\n")
    state.devSearchScan = undefined
    const shard = await loadVirtualModule(resolveVirtualModuleId(shardId)!, state)
    const { default: value } = await import(
      /* @vite-ignore */ `data:text/javascript;base64,${Buffer.from(shard!).toString("base64")}`
    )

    expect(value[1].map(([text]: [string]) => text)).toStrictEqual(["", " Run the installer."])
    const fresh = await loadVirtualModule("\0virtual:ardo/search-headings", state)
    expect(fresh).toContain("Setup")
    expect(fresh).not.toContain(shardId)
  } finally {
    await fs.rm(root, { recursive: true, force: true })
  }
})
