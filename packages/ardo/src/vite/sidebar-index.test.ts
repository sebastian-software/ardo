import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { generateContextSidebars, generateSidebar } from "./sidebar-index"
import { generateContextSectionIndexes } from "./sidebar-section-indexes"

let routesDir: string
const routeMetadataKeys = new Set(["localeId", "publicPath", "routePath", "versionId"])

beforeEach(async () => {
  routesDir = await fs.mkdtemp(path.join(os.tmpdir(), "ardo-sidebar-"))
})

afterEach(async () => {
  await fs.rm(routesDir, { force: true, recursive: true })
})

describe("generateSidebar", () => {
  it("reads localized metadata with the same heading syntax as route compilation", async () => {
    await writeRoute("de/guide/index.mdx", "---\ntitle: Anleitung\n---\n\n## Einstieg {#start}\n")
    await writeRoute(
      "de/guide/start.mdx",
      "---\ntitle: Erste Schritte\n---\n\n## Installation {#install}\n"
    )
    const options = { localeIds: ["de"], localeId: "de", markdown: { headingAttributes: true } }
    const sidebars = await generateContextSidebars(routesDir, options)
    expect(sidebars["de:guide"]).toContainEqual(
      expect.objectContaining({ text: "Erste Schritte", link: "/de/guide/start" })
    )
    expect(await generateContextSectionIndexes(routesDir, options)).toStrictEqual({
      "de:guide": "/de/guide",
    })
  })

  it("keeps the default generated order when no section order is configured", async () => {
    await writeRoute(
      "guide/second.mdx",
      `---
title: Second
order: 2
---
`
    )
    await writeRoute(
      "guide/first.mdx",
      `---
title: First
order: 1
---
`
    )
    await writeRoute("architecture/overview.mdx", "---\ntitle: Overview\n---\n")
    await writeRoute("reference/api.mdx", "---\ntitle: API\n---\n")

    expect(toVirtualSidebar(await generateSidebar(routesDir))).toStrictEqual([
      {
        text: "Architecture",
        items: [{ text: "Overview", link: "/architecture/overview" }],
      },
      {
        text: "Guide",
        items: [
          { text: "First", link: "/guide/first" },
          { text: "Second", link: "/guide/second" },
        ],
      },
      {
        text: "Reference",
        items: [{ text: "API", link: "/reference/api" }],
      },
    ])
  })

  it("prioritizes configured top-level sections and appends unlisted sections", async () => {
    await writeRoute("architecture/overview.mdx", "---\ntitle: Overview\n---\n")
    await writeRoute("archive/old.mdx", "---\ntitle: Old\n---\n")
    await writeRoute("guide/zeta.mdx", "---\ntitle: Zeta\n---\n")
    await writeRoute("guide/alpha.mdx", "---\ntitle: Alpha\n---\n")
    await writeRoute("quality/checks.mdx", "---\ntitle: Checks\n---\n")
    await writeRoute("reference/api.mdx", "---\ntitle: API\n---\n")

    const sidebar = await generateSidebar(routesDir, {
      sectionOrder: ["guide", "reference", "quality", "architecture"],
    })

    expect(toVirtualSidebar(sidebar)).toStrictEqual([
      {
        text: "Guide",
        items: [
          { text: "Alpha", link: "/guide/alpha" },
          { text: "Zeta", link: "/guide/zeta" },
        ],
      },
      {
        text: "Reference",
        items: [{ text: "API", link: "/reference/api" }],
      },
      {
        text: "Quality",
        items: [{ text: "Checks", link: "/quality/checks" }],
      },
      {
        text: "Architecture",
        items: [{ text: "Overview", link: "/architecture/overview" }],
      },
      {
        text: "Archive",
        items: [{ text: "Old", link: "/archive/old" }],
      },
    ])
  })

  it("uses directory index frontmatter for generated directory nodes", async () => {
    await writeRoute(
      "guide/index.mdx",
      `---
title: Guidebook
order: 20
collapsed: true
---
`
    )
    await writeRoute("guide/intro.mdx", "---\ntitle: Intro\n---\n")
    await writeRoute(
      "reference/index.md",
      `---
title: Reference API
order: 10
collapsed: false
---
`
    )
    await writeRoute("reference/api.mdx", "---\ntitle: API\n---\n")
    await writeRoute("archive/old.mdx", "---\ntitle: Old\n---\n")

    expect(toVirtualSidebar(await generateSidebar(routesDir))).toStrictEqual([
      {
        text: "Reference API",
        link: "/reference",
        collapsed: false,
        items: [{ text: "API", link: "/reference/api" }],
      },
      {
        text: "Guidebook",
        link: "/guide",
        collapsed: true,
        items: [{ text: "Intro", link: "/guide/intro" }],
      },
      {
        text: "Archive",
        items: [{ text: "Old", link: "/archive/old" }],
      },
    ])
  })

  it("omits leaf markdown routes with sidebar false", async () => {
    await writeRoute("guide/visible.mdx", "---\ntitle: Visible\n---\n")
    await writeRoute(
      "guide/hidden.mdx",
      `---
title: Hidden
sidebar: false
---
`
    )
    await writeRoute(
      "private/hidden.mdx",
      `---
title: Hidden
sidebar: false
---
`
    )

    expect(toVirtualSidebar(await generateSidebar(routesDir))).toStrictEqual([
      {
        text: "Guide",
        items: [{ text: "Visible", link: "/guide/visible" }],
      },
    ])
  })

  it("skips malformed leaf frontmatter without dropping the rest of the sidebar", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {
      /* Silence expected test output. */
    })
    await writeRoute("guide/visible.mdx", "---\ntitle: Visible\n---\n")
    await writeRoute("guide/broken.mdx", "---\n: bad\n---\n")

    expect(toVirtualSidebar(await generateSidebar(routesDir))).toStrictEqual([
      {
        text: "Guide",
        items: [{ text: "Visible", link: "/guide/visible" }],
      },
    ])
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining(path.join(routesDir, "guide", "broken.mdx"))
    )
    warn.mockRestore()
  })

  it("keeps child pages when directory index metadata is malformed", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {
      /* Silence expected test output. */
    })
    await writeRoute("guide/index.mdx", "---\n: bad\n---\n")
    await writeRoute("guide/intro.mdx", "---\ntitle: Intro\n---\n")

    expect(toVirtualSidebar(await generateSidebar(routesDir))).toStrictEqual([
      {
        text: "Guide",
        link: "/guide",
        items: [{ text: "Intro", link: "/guide/intro" }],
      },
    ])
    warn.mockRestore()
  })

  it("groups sidebars by top-level folder for context-driven sites", async () => {
    await writeRoute("guide/getting-started.mdx", "---\ntitle: Getting Started\n---\n")
    await writeRoute("guide/advanced.mdx", "---\ntitle: Advanced\n---\n")
    await writeRoute(
      "api-reference/components/index.md",
      "---\ntitle: Components\nsidebar: leaf\n---\n"
    )
    await writeRoute("api-reference/components/foo.md", "---\ntitle: Foo\n---\n")
    await writeRoute("home.tsx", "// not a markdown file, ignored\n")

    expect(toVirtualSidebar(await generateContextSidebars(routesDir))).toStrictEqual({
      guide: [
        { text: "Advanced", link: "/guide/advanced" },
        { text: "Getting Started", link: "/guide/getting-started" },
      ],
      "api-reference": [{ text: "Components", link: "/api-reference/components" }],
    })
  })

  it("adds route identity metadata to generated sidebar links", async () => {
    await writeRoute("guide/getting-started.mdx", "---\ntitle: Getting Started\n---\n")

    await expect(
      generateContextSidebars(routesDir, {
        basePath: "/v3/",
        localeId: "en",
        versionId: "v3",
      })
    ).resolves.toStrictEqual({
      guide: [
        {
          text: "Getting Started",
          link: "/guide/getting-started",
          routePath: "/guide/getting-started",
          publicPath: "/v3/en/guide/getting-started",
          versionId: "v3",
          localeId: "en",
        },
      ],
    })
  })

  it("keeps generated context sidebars separate by locale while preserving runtime locale links", async () => {
    await writeRoute("en/guide/start.mdx", "---\ntitle: Start\n---\n")
    await writeRoute("de/guide/start.mdx", "---\ntitle: Einstieg\n---\n")

    await expect(
      generateContextSidebars(routesDir, { basePath: "/v3/", localeIds: ["en", "de"] })
    ).resolves.toStrictEqual({
      "de:guide": [
        {
          text: "Einstieg",
          link: "/de/guide/start",
          routePath: "/guide/start",
          publicPath: "/v3/de/guide/start",
          localeId: "de",
        },
      ],
      "en:guide": [
        {
          text: "Start",
          link: "/en/guide/start",
          routePath: "/guide/start",
          publicPath: "/v3/en/guide/start",
          localeId: "en",
        },
      ],
    })
  })

  it("renders a folder as a leaf link when its index sets sidebar: leaf", async () => {
    await writeRoute(
      "api/index.md",
      `---
title: API Reference
sidebar: leaf
---
`
    )
    await writeRoute("api/foo.md", "---\ntitle: Foo\n---\n")
    await writeRoute("api/bar.md", "---\ntitle: Bar\n---\n")
    await writeRoute("guide/intro.mdx", "---\ntitle: Intro\n---\n")

    expect(toVirtualSidebar(await generateSidebar(routesDir))).toStrictEqual([
      {
        text: "API Reference",
        link: "/api",
      },
      {
        text: "Guide",
        items: [{ text: "Intro", link: "/guide/intro" }],
      },
    ])
  })

  it("skips an unreadable page without dropping the rest of the sidebar", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {
      /* Silence expected test output. */
    })
    await writeRoute("guide/visible.mdx", "---\ntitle: Visible\n---\n")
    await fs.symlink(path.join(routesDir, "missing.md"), path.join(routesDir, "guide", "gone.md"))

    const expected = [{ text: "Visible", link: "/guide/visible" }]
    expect(toVirtualSidebar(await generateSidebar(routesDir))).toStrictEqual([
      { text: "Guide", items: expected },
    ])
    expect(toVirtualSidebar(await generateContextSidebars(routesDir))).toStrictEqual({
      guide: expected,
    })
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining(path.join(routesDir, "guide", "gone.md"))
    )
    warn.mockRestore()
  })

  it("returns an empty sidebar only when the routes directory is missing", async () => {
    const missingDir = path.join(routesDir, "missing")
    await expect(generateSidebar(missingDir)).resolves.toStrictEqual([])
    await expect(generateContextSidebars(missingDir)).resolves.toStrictEqual({})
  })

  it("reports directory scan errors instead of returning an empty sidebar", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {
      /* Silence expected test output. */
    })
    await writeRoute("guide/locked/page.md", "---\ntitle: Page\n---\n")
    const lockedDir = path.join(routesDir, "guide", "locked")
    // Inject the failure instead of using chmod, which root (the CI container user) ignores.
    const readdirSpy = failReaddirFor(lockedDir)
    try {
      await expect(generateSidebar(routesDir)).rejects.toMatchObject({ code: "EACCES" })
      await expect(generateContextSidebars(routesDir)).rejects.toMatchObject({ code: "EACCES" })
      expect(readdirSpy).toHaveBeenCalledWith(lockedDir, expect.anything())
    } finally {
      readdirSpy.mockRestore()
      warn.mockRestore()
    }
  })

  it("lists only files the route scanner treats as pages", async () => {
    await writeRoute("guide/_draft.md", "---\ntitle: Draft\n---\n")
    await writeRoute("guide/home.md", "---\ntitle: Guide Home\n---\n")
    await writeRoute("guide/intro.md", "---\ntitle: Intro\n---\n")

    expect(toVirtualSidebar(await generateSidebar(routesDir))).toStrictEqual([
      {
        text: "Guide Home",
        link: "/guide",
        items: [{ text: "Intro", link: "/guide/intro" }],
      },
    ])
    await expect(generateContextSectionIndexes(routesDir)).resolves.toStrictEqual({
      guide: "/guide",
    })
  })

  it("prefixes a localized leaf folder link with its locale", async () => {
    await writeRoute("de/guide/a.md", "---\ntitle: A\n---\n")
    await writeRoute("de/guide/api/index.md", "---\ntitle: API\nsidebar: leaf\n---\n")
    await writeRoute("de/guide/api/foo.md", "---\ntitle: Foo\n---\n")

    expect(
      toVirtualSidebar(await generateContextSidebars(routesDir, { localeIds: ["de"] }))
    ).toStrictEqual({
      "de:guide": [
        { text: "A", link: "/de/guide/a" },
        { text: "API", link: "/de/guide/api" },
      ],
    })
  })

  it("sorts titles the same way regardless of the machine locale", async () => {
    const originalLocaleCompare = String.prototype.localeCompare
    // Simulate a build machine whose default collation puts "Ä" after "Z".
    const localeCompare = vi.spyOn(String.prototype, "localeCompare").mockImplementation(function (
      this: string,
      ...args: [string, Intl.LocalesArgument?]
    ) {
      const [that, locales = "sv"] = args
      return originalLocaleCompare.call(this, that, locales)
    })
    await writeRoute("guide/zeta.md", "---\ntitle: Zeta\n---\n")
    await writeRoute("guide/apfel.md", "---\ntitle: Äpfel\n---\n")

    try {
      expect(toVirtualSidebar(await generateContextSidebars(routesDir))).toStrictEqual({
        guide: [
          { text: "Äpfel", link: "/guide/apfel" },
          { text: "Zeta", link: "/guide/zeta" },
        ],
      })
    } finally {
      localeCompare.mockRestore()
    }
  })

  it("only strips markdown extensions from the end of sidebar paths", async () => {
    await writeRoute("v1.md/changelog.md", "---\ntitle: Changelog\n---\n")

    expect(toVirtualSidebar(await generateSidebar(routesDir))).toStrictEqual([
      {
        text: "V1.Md",
        items: [{ text: "Changelog", link: "/v1.md/changelog" }],
      },
    ])
  })
})

describe("generateContextSectionIndexes", () => {
  it("links only the section folders that have their own index page", async () => {
    await writeRoute("api-reference/index.md", "---\ntitle: API Reference\n---\n")
    await writeRoute("api-reference/functions/define-config.md", "---\ntitle: defineConfig\n---\n")
    await writeRoute("guide/getting-started.mdx", "---\ntitle: Getting Started\n---\n")

    await expect(generateContextSectionIndexes(routesDir)).resolves.toStrictEqual({
      "api-reference": "/api-reference",
    })
  })

  it("keys localized section indexes by locale", async () => {
    await writeRoute("en/guide/index.md", "---\ntitle: Guide\n---\n")
    await writeRoute("de/guide/index.md", "---\ntitle: Anleitung\n---\n")

    await expect(
      generateContextSectionIndexes(routesDir, { localeIds: ["en", "de"] })
    ).resolves.toStrictEqual({ "de:guide": "/de/guide", "en:guide": "/en/guide" })
  })
})

async function writeRoute(relativePath: string, content: string): Promise<void> {
  const filePath = path.join(routesDir, relativePath)
  await fs.mkdir(path.dirname(filePath), { recursive: true })
  await fs.writeFile(filePath, content, "utf8")
}

function toVirtualSidebar(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => toVirtualSidebar(item))
  }

  if (!isRecord(value)) {
    return value
  }

  return Object.fromEntries(
    Object.entries(value).flatMap(([key, item]) =>
      isRouteMetadataKey(key) || item === undefined ? [] : [[key, toVirtualSidebar(item)]]
    )
  )
}

function isRouteMetadataKey(key: string): boolean {
  return routeMetadataKeys.has(key)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value != null && typeof value === "object"
}

/** Makes `fs.readdir` reject with EACCES for one directory and behave normally elsewhere. */
function failReaddirFor(directory: string) {
  const readdir = fs.readdir.bind(fs)
  const failing = async (...args: Parameters<typeof fs.readdir>) => {
    if (path.resolve(String(args[0])) !== directory) return Reflect.apply(readdir, fs, args)
    throw Object.assign(new Error(`EACCES: permission denied, scandir '${directory}'`), {
      code: "EACCES",
    })
  }
  return vi.spyOn(fs, "readdir").mockImplementation(failing as unknown as typeof fs.readdir)
}
