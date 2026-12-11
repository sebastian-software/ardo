import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { ArdoPageProvider } from "../runtime/page"
import { ArdoGeneratedSidebar } from "./GeneratedSidebar"
import {
  ArdoGeneratedSidebarRecorderContext,
  loadGeneratedSidebars,
  readGeneratedSidebar,
} from "./generated-sidebar-data"

const load = vi.hoisted(() => ({ count: 0 }))

// The browser's shape of the module: no tree is eager, each section loads on its own.
vi.mock("virtual:ardo/generated-sidebars", () => ({
  sections: { "en:guide": "/en/guide/start", "en:api": "/en/api/reference" },
  sidebars: {},
  loaders: {
    "en:guide": async () => {
      load.count += 1
      return { default: [{ text: "Start", link: "/en/guide/start" }] }
    },
    "en:api": async () => ({ default: [{ text: "Reference", link: "/en/api/reference" }] }),
  },
}))

function renderGeneratedSidebar(section: string, record?: (key: string) => void): string {
  return renderToStaticMarkup(
    <ArdoGeneratedSidebarRecorderContext value={record}>
      <ArdoPageProvider path="/en/guide/start">
        <ArdoGeneratedSidebar section={section} />
      </ArdoPageProvider>
    </ArdoGeneratedSidebarRecorderContext>
  )
}

describe("generated sidebar data", () => {
  it("records the sidebars a render reads and renders the ones the page loaded", async () => {
    const recorded: string[] = []
    expect(renderGeneratedSidebar("guide", (key) => recorded.push(key))).toBe("")
    expect(renderGeneratedSidebar("unknown", (key) => recorded.push(key))).toBe("")
    expect(recorded).toStrictEqual(["en:guide"])

    await loadGeneratedSidebars(["en:guide", "en:guide", "missing"])
    await loadGeneratedSidebars(["en:guide"])
    expect(load.count).toBe(1)
    expect(renderGeneratedSidebar("guide")).toContain('href="/en/guide/start/"')
    // Another section stays unloaded until a page renders it.
    expect(readGeneratedSidebar("api", "/en/guide/start")).toStrictEqual([])
  })
})
