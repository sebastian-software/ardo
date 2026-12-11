import type * as NodePath from "node:path"

import { describe, expect, it, vi } from "vitest"

// Resolve paths as Node does on Windows, where path.relative joins segments with backslashes.
vi.mock("node:path", async (importOriginal) => {
  const { win32 } = await importOriginal<typeof NodePath>()
  return { ...win32, default: win32 }
})

const { resolveRouteFileIdentity } = await import("./route-manifest")

describe("route identity with Windows paths", () => {
  const routesDir = String.raw`C:\site\app\routes`

  it("names the source path with forward slashes, as edit links and search ids need", () => {
    expect(
      resolveRouteFileIdentity({
        extension: ".md",
        filePath: String.raw`C:\site\app\routes\guide\getting-started.md`,
        options: {},
        routesDir,
      })
    ).toMatchObject({
      identity: { routePath: "/guide/getting-started" },
      relativePath: "guide/getting-started.md",
    })
  })

  it("keeps the locale directory in the source path of a localized page", () => {
    expect(
      resolveRouteFileIdentity({
        extension: ".mdx",
        filePath: String.raw`C:\site\app\routes\de\guide\start.mdx`,
        options: { localeIds: ["en", "de"], localeId: "en" },
        routesDir,
      })
    ).toMatchObject({ localeId: "de", relativePath: "de/guide/start.mdx" })
  })
})
