import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { resolveConfig } from "../config"
import {
  generatedSidebarSectionId,
  readGeneratedSidebarSectionKey,
} from "./generated-sidebar-modules"
import {
  loadVirtualModule,
  RESOLVED_IDS,
  resolveVirtualModuleId,
  VIRTUAL_GENERATED_SIDEBARS_ID,
} from "./virtual-modules"

describe("generated sidebar modules", () => {
  let root: string
  let state: Parameters<typeof loadVirtualModule>[1]

  beforeEach(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), "ardo-generated-sidebars-"))
    const routesDir = path.join(root, "app/routes")
    for (const [locale, section, title] of [
      ["en", "guide", "Getting started"],
      ["en", "api", "Reference"],
      ["de", "guide", "Erste Schritte"],
    ]) {
      const dir = path.join(routesDir, locale, section)
      await fs.mkdir(dir, { recursive: true })
      await fs.writeFile(path.join(dir, "start.mdx"), `---\ntitle: ${title}\n---\n\nText.`)
    }
    await fs.writeFile(path.join(routesDir, "en/guide/index.mdx"), "---\ntitle: Guide\n---\n")
    state = {
      routesDir,
      resolvedConfig: resolveConfig(
        { title: "Docs", i18n: { defaultLocale: "en", locales: [{ id: "en" }, { id: "de" }] } },
        root
      ),
    }
  })

  afterEach(async () => {
    await fs.rm(root, { recursive: true, force: true })
  })

  it("keeps only the section landing links eager in the browser", async () => {
    const code = await loadVirtualModule(
      RESOLVED_IDS[VIRTUAL_GENERATED_SIDEBARS_ID],
      state,
      "client"
    )

    expect(code).toContain(
      'export const sections = {"en:api":"/en/api/start","en:guide":"/en/guide","de:guide":"/de/guide/start"};'
    )
    expect(code).toContain("export const sidebars = {};")
    expect(code).toContain(
      '"en:guide": () => import("virtual:ardo/generated-sidebars?section=en%3Aguide")'
    )
    expect(code).not.toContain("Getting started")
  })

  it("gives the server render every tree synchronously", async () => {
    const code = await loadVirtualModule(
      RESOLVED_IDS[VIRTUAL_GENERATED_SIDEBARS_ID],
      state,
      "server"
    )

    expect(code).toContain("Getting started")
    expect(code).toContain("Erste Schritte")
    expect(code).toContain("export const loaders = {};")
  })

  it("serves one section's tree without route identity fields", async () => {
    const id = resolveVirtualModuleId(generatedSidebarSectionId("de:guide"))
    expect(id).toBe("\0virtual:ardo/generated-sidebars?section=de%3Aguide")

    const code = await loadVirtualModule(id!, state)
    const items: unknown = JSON.parse(code!.slice("export default ".length))
    expect(items).toStrictEqual([{ text: "Erste Schritte", link: "/de/guide/start" }])
    expect(code).not.toContain("Getting started")
  })

  it("serves frontmatter sidebar labels and badges in lazy trees", async () => {
    await fs.writeFile(
      path.join(root, "app/routes/de/guide/start.mdx"),
      "---\ntitle: Erste Schritte\nsidebar:\n  label: Einstieg\n  badge: Neu\n---\n\nText."
    )
    const id = resolveVirtualModuleId(generatedSidebarSectionId("de:guide"))
    const code = await loadVirtualModule(id!, state)
    expect(JSON.parse(code!.slice("export default ".length))).toStrictEqual([
      { text: "Einstieg", badge: "Neu", link: "/de/guide/start" },
    ])
  })

  it("reads a section key from module ids and manifest keys", () => {
    expect(readGeneratedSidebarSectionKey(generatedSidebarSectionId("en:guide"))).toBe("en:guide")
    expect(
      readGeneratedSidebarSectionKey("../../virtual:ardo/generated-sidebars?section=api-reference")
    ).toBe("api-reference")
    expect(readGeneratedSidebarSectionKey("virtual:ardo/generated-sidebars")).toBeUndefined()
    expect(
      readGeneratedSidebarSectionKey("virtual:ardo/generated-sidebars?section=%E0")
    ).toBeUndefined()
    expect(resolveVirtualModuleId("virtual:ardo/generated-sidebars?other=1")).toBeUndefined()
  })
})
