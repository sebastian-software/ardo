import { decode } from "@jridgewell/sourcemap-codec"
import { CodeCompiler } from "ferromark"
import fs from "node:fs/promises"
import path from "node:path"
import { type ComponentType, createElement, type ReactNode } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { createServer, type Plugin, type TransformResult, type ViteDevServer } from "vite"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { PostImage } from "../images/types"
import { builtInMdxNames } from "../mdx/built-in-names"
import { useMDXComponents } from "../mdx/provider"
import { createMdxPlugin } from "./mdx-plugin"
import { normalizePath } from "./path-utils"

const packageRoot = path.resolve(import.meta.dirname, "../..")
let tempDirectory: string
let server: undefined | ViteDevServer
/** Files the Ferromark plugin asked Vite to watch during the current test. */
let watchedFiles: string[] = []

beforeEach(async () => {
  watchedFiles = []
  tempDirectory = await fs.mkdtemp(path.join(packageRoot, ".mdx-compiler-test-"))
  await writeHarnessModules()
  server = await createServer({
    appType: "custom",
    configFile: false,
    logLevel: "silent",
    plugins: [createMdxPlugin(undefined)],
    resolve: {
      alias: [
        { find: "ardo/mdx-provider", replacement: path.join(tempDirectory, "provider.mjs") },
        { find: "ardo/runtime", replacement: path.join(tempDirectory, "runtime.mjs") },
        { find: "ardo/ui", replacement: path.join(tempDirectory, "ui.mjs") },
      ],
    },
    root: packageRoot,
    server: { middlewareMode: true },
  })
})

afterEach(async () => {
  vi.restoreAllMocks()
  await server?.close()
  await fs.rm(tempDirectory, { force: true, recursive: true, maxRetries: 5, retryDelay: 50 })
})

describe("createMdxPlugin", () => {
  it.each([
    [
      "named function declaration",
      'export default function Layout({ children }) { return <main data-layout="named">{children}</main> }\n\ncontent',
      'data-layout="named"',
    ],
    [
      "anonymous function declaration",
      'export default function ({ children }) { return <main data-layout="anonymous">{children}</main> }\n\ncontent',
      'data-layout="anonymous"',
    ],
    [
      "expression default export",
      'export default ({ children }) => <article data-layout="expression">{children}</article>;\n\ncontent',
      'data-layout="expression"',
    ],
    [
      "imported default layout",
      'import Layout from "./layout.mjs";\nexport default Layout;\n\ncontent',
      'data-layout="imported"',
    ],
    [
      "re-exported default layout",
      'export { default } from "./layout.mjs";\n\ncontent',
      'data-layout="imported"',
    ],
  ])("renders an authored %s around the generated content", async (_name, source, marker) => {
    await fs.writeFile(path.join(tempDirectory, "layout.mjs"), layoutModule)
    const { default: route } = await loadRoute(source)
    const view = renderToStaticMarkup(createElement(route))

    expect(view).toContain(marker)
    expect(view).toContain("content")
  })

  it("keeps Mermaid fences as code blocks without markdown.mermaid and uses provider overrides", async () => {
    const { default: route } = await loadRoute(
      '```mermaid\ngraph TD\n  A --> B\n```\n\n```ts title="source.ts"\nconst answer = 42\n```'
    )
    const view = renderToStaticMarkup(
      createElement(route, {
        components: {
          CodeBlock: ({ code }: { code: string }) => createElement("mark", null, code),
          wrapper: ({ children }: { children: ReactNode }) =>
            createElement("article", { "data-provider-wrapper": true }, children),
        },
      })
    )

    expect(view).toContain('<article data-provider-wrapper="true">')
    expect(view).toContain("<mark>graph TD\n  A --&gt; B\n</mark>")
    expect(view).toContain("<mark>const answer = 42\n</mark>")
  })

  it("renders Markdown fences with Ferriki JSX and preserves fence metadata", async () => {
    const { default: route } = await loadRoute(
      '```ts title="source.ts" [API] showLineNumbers {1}\nconst answer = 42\n```'
    )
    const view = renderToStaticMarkup(createElement(route))

    expect(view).toContain('<aside data-title="source.ts" data-language="ts" data-label="API"')
    expect(view).toContain('data-line-numbers="true"')
    expect(view).toContain('data-ln="1"')
    expect(view).toMatch(/class="[^"]*highlighted/u)
    expect(view).toContain("const")
    expect(view).toContain("answer")
    expect(view).toContain("--shiki-light:")
    expect(view).toContain("--shiki-dark:")
  })

  it("uses one default code-block wrapper and copy button for a native fence", async () => {
    const { default: route } = await loadRoute(
      '```ts title="source.ts" [API] showLineNumbers {1}\nconst answer = 42\n```'
    )
    function Page() {
      return createElement(route, {
        components: {
          ...useMDXComponents(),
          wrapper: ({ children }: { children: ReactNode }) =>
            createElement("article", null, children),
        },
      })
    }
    const view = renderToStaticMarkup(createElement(Page))

    expect(view.match(/<button\b/gu)).toHaveLength(1)
    expect(view.match(/<pre\b/gu)).toHaveLength(1)
    expect(view).toContain('data-lang="ts" data-label="API"')
    expect(view).toContain(">source.ts</div>")
    expect(view).toContain('data-ln="1"')
    expect(view).toContain("--shiki-light:")
    expect(view).toContain("--shiki-dark:")
  })

  it("keeps imported components in module scope and resolves Unicode/provider components", async () => {
    await fs.writeFile(
      path.join(tempDirectory, "components.mjs"),
      `import { jsx } from "react/jsx-runtime";\nexport function Button() { return jsx("span", { children: "import-owned" }); }\n`
    )
    const { default: route } = await loadRoute(
      'import { Button } from "./components.mjs";\n\n<Button />\n\n<ProviderButton />\n\n<α />',
      "components.mdx"
    )
    const view = renderToStaticMarkup(
      createElement(route, {
        components: {
          Button: () => createElement("span", null, "provider-button"),
          ProviderButton: () => createElement("span", null, "provider-owned"),
          α: () => createElement("span", null, "unicode-owned"),
        },
      })
    )

    expect(view).toContain("import-owned")
    expect(view).not.toContain("provider-button")
    expect(view).toContain("provider-owned")
    expect(view).toContain("unicode-owned")
  })

  it("resolves underscore-prefixed authored components and route props", async () => {
    const { default: route } = await loadRoute("<_ardoComponents />\n\n<props.Foo />")
    const view = renderToStaticMarkup(
      createElement(route, {
        Foo: () => createElement("span", null, "route-prop"),
        components: {
          _ardoComponents: () => createElement("span", null, "authored-root"),
        },
      })
    )

    expect(view).toContain("authored-root")
    expect(view).toContain("route-prop")
  })

  it.each([
    ["a Ferromark binding", "export const MDXContent = 1\n\ncontent"],
    ["an Ardo route binding", "export const _ardoRoute = 1\n\ncontent"],
  ])("rejects an authored declaration of %s", async (_name, source) => {
    await expect(loadRoute(source)).rejects.toThrow(/is reserved in MDX module output/u)
  })

  it("locates invalid frontmatter in the page that declares it", async () => {
    const file = path.join(tempDirectory, "bad.md")
    await expect(
      transformMarkdownFile('---\ntitle: "unterminated\nfoo: [\n---\n\n# Bad\n', "bad.md")
    ).rejects.toMatchObject({
      message: expect.stringContaining("Invalid YAML frontmatter"),
      loc: { file: normalizePath(file), line: 4, column: 0 },
      frame: expect.stringContaining("4 | ---\n  | ^"),
    })
  })

  it("replaces the provider wrapper with an authored layout", async () => {
    const { default: route } = await loadRoute(
      'export default ({ children }) => <article data-layout="authored">{children}</article>;\n\ncontent'
    )
    const view = renderToStaticMarkup(createElement(route))

    expect(view).toContain('<article data-layout="authored">')
    expect(view).not.toContain("<section>")
  })

  it("names an undefined component when it renders", async () => {
    const { default: route } = await loadRoute("<Missing />")

    expect(() => renderToStaticMarkup(createElement(route))).toThrow(/`Missing`/u)
  })

  it("leaves raw Markdown imports to Vite's asset handling", async () => {
    const source = "# Raw source\n\n<Example />\n"
    const routePath = path.join(tempDirectory, "raw.mdx")
    await fs.writeFile(routePath, source)
    const rawModule = await getRunningServer().ssrLoadModule(`${routePath}?raw`)

    expect(getModuleDefault(rawModule)).toBe(source)
  })

  it("exports native frontmatter and the exact heading IDs used for rendered headings", async () => {
    const module = await loadRoute(
      "---\ntitle: Guide\n---\n# Guide\n\n## Introduction\n\nText",
      "metadata.mdx"
    )
    const view = renderToStaticMarkup(createElement(module.default))

    expect(module.frontmatter).toStrictEqual({ title: "Guide" })
    expect(module.toc).toStrictEqual([{ id: "introduction", level: 2, text: "Introduction" }])
    expect(view).not.toContain(">Guide</h1>")
    expect(view).toContain('id="introduction"')
  })

  it("keeps an authored frontmatter binding in the page data context", async () => {
    const module = await loadRoute('export const frontmatter = { title: "Authored" }\n\nText')
    const view = renderToStaticMarkup(createElement(module.default))

    expect(module.frontmatter).toStrictEqual({ title: "Authored" })
    expect(view).toContain('data-frontmatter-title="Authored"')
  })

  it("re-exports imported frontmatter and keeps the generated outline in page data", async () => {
    await fs.writeFile(
      path.join(tempDirectory, "data.mjs"),
      'export const frontmatter = { title: "Local" };\nexport const toc = [];\n'
    )
    const module = await loadRoute(
      'import { frontmatter, toc } from "./data.mjs";\n\n## Section\n\nText'
    )
    const view = renderToStaticMarkup(createElement(module.default))

    expect(module.frontmatter).toStrictEqual({ title: "Local" })
    expect(module.toc).toStrictEqual([])
    expect(view).toContain('data-frontmatter-title="Local"')
    expect(view).toContain('data-toc="section"')
  })

  it.each(["bare", "default"])("exports a route handle for the %s layout", async (layout) => {
    const module = await loadRoute(`---\nlayout: ${layout}\n---\nText`)

    expect(module.handle).toStrictEqual({ layout })
  })

  it.each(["reading", "page"])("exports the %s content width", async (contentWidth) => {
    const module = await loadRoute(`---\ncontentWidth: ${contentWidth}\n---\nText`)
    expect(module.handle).toStrictEqual({ contentWidth })
  })

  it.each([true, false])("exports the fullWidth=%s page exception", async (fullWidth) => {
    const module = await loadRoute(`---\nlayout: bare\nfullWidth: ${fullWidth}\n---\nText`)
    expect(module.handle).toStrictEqual({ layout: "bare", fullWidth })
  })

  it("supports a wide Markdown page without changing its layout", async () => {
    const module = await loadRoute("---\nfullWidth: true\n---\nText", "wide.md")
    expect(module.handle).toStrictEqual({ fullWidth: true })
  })

  it("keeps the authored handle ahead of frame frontmatter", async () => {
    const module = await loadRoute(
      "---\nfullWidth: true\n---\nexport const handle = { fullWidth: false }\n\nText"
    )
    expect(module.handle).toStrictEqual({ fullWidth: false })
  })

  it("maps authored ESM through Oxc using UTF-16 columns after Unicode text", async () => {
    const sourceLine = '  const note = "😀"; throw new Error("broken 🧪");'
    const source = `# Intro "😀"\nexport function fail() {\n${sourceLine}\n}\n\n# Body`
    const result = await transformMarkdownFile(source, "source-map.mdx")
    const generatedLines = result.code.split("\n")
    const generatedLine = generatedLines.findIndex((line) => line.includes("throw new Error"))
    const generatedColumn = generatedLines[generatedLine]?.indexOf("throw new Error") ?? -1
    const mappings = decode(result.map?.mappings ?? "")
    const segment = [...(mappings[generatedLine] ?? [])]
      .reverse()
      .find((candidate) => candidate[0] <= generatedColumn && candidate.length >= 4)

    expect(segment?.[2]).toBe(2)
    expect(segment?.[3]).toBe(sourceLine.indexOf("throw"))
  })
})

async function loadRoute(source: string, filename = "route.mdx") {
  const routePath = path.join(tempDirectory, filename)
  await fs.writeFile(routePath, source)
  const loadedModule = await getRunningServer().ssrLoadModule(routePath)
  if (!isRouteModule(loadedModule))
    throw new Error("The Markdown route module has an invalid shape.")
  return loadedModule
}

async function transformMarkdownFile(source: string, filename: string): Promise<TransformResult> {
  const sourcePath = path.join(tempDirectory, filename)
  await fs.writeFile(sourcePath, source)
  const result = await getRunningServer().transformRequest(sourcePath, { ssr: true })
  if (result == null) throw new Error("Vite did not transform the Markdown source file.")
  return result
}

function getRunningServer(): ViteDevServer {
  if (server == null) throw new Error("The Vite test server was not started.")
  return server
}

type RouteModule = {
  default: ComponentType<Record<string, unknown>>
  frontmatter?: Record<string, unknown>
  handle?: unknown
  toc?: unknown[]
}

function isRouteModule(module: unknown): module is RouteModule {
  return (
    isRecord(module) &&
    typeof module.default === "function" &&
    (module.frontmatter === undefined || isRecord(module.frontmatter)) &&
    (module.toc === undefined || Array.isArray(module.toc))
  )
}

function getModuleDefault(module: unknown): unknown {
  if (!isRecord(module)) throw new Error("Vite returned an invalid module namespace.")
  return module.default
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value != null && typeof value === "object" && !Array.isArray(value)
}

async function writeHarnessModules(): Promise<void> {
  await Promise.all([
    fs.writeFile(
      path.join(tempDirectory, "provider.mjs"),
      `import { jsx } from "react/jsx-runtime";\n` +
        `export { missingMdxReference } from "../src/mdx/missing-reference.ts";\n` +
        `const wrapper = ({ children }) => jsx("section", { children });\n` +
        `const CodeBlock = (props) => jsx("aside", { "data-title": props.title, ` +
        `"data-language": props.language, "data-label": props["data-label"], ` +
        `"data-line-numbers": props.lineNumbers, children: props.children ?? props.code });\n` +
        `export function useArdoRouteMDXComponents(builtIns = {}) { ` +
        `return { wrapper, CodeBlock, ...builtIns }; }\n`
    ),
    // Generated routes import the other built-ins their page references from `ardo/ui`.
    fs.writeFile(
      path.join(tempDirectory, "ui.mjs"),
      builtInMdxNames
        .map((name) => `export const Ardo${name} = ({ children }) => children ?? null;\n`)
        .join("")
    ),
    fs.writeFile(
      path.join(tempDirectory, "runtime.mjs"),
      `import { jsx } from "react/jsx-runtime";\n` +
        `export function ArdoPageDataProvider({ children, frontmatter, toc }) { ` +
        `return jsx("div", { "data-frontmatter-title": frontmatter.title ?? "", ` +
        `"data-toc": toc.map((item) => item.id).join(","), children }); }\n`
    ),
  ])
}

const layoutModule =
  `import { jsx } from "react/jsx-runtime";\n` +
  `export default function Layout({ children }) { ` +
  `return jsx("main", { "data-layout": "imported", children }); }\n`

describe("compiled route cache", () => {
  it("compiles a route once for every plugin instance and request variant", async () => {
    const prepare = vi.spyOn(CodeCompiler.prototype, "prepare")
    const id = path.join(tempDirectory, "cached.mdx")
    const first = await transformRoute(createMdxPlugin(undefined), "# Cached", id)
    const variant = await transformRoute(
      createMdxPlugin(undefined),
      "# Cached",
      `${id}?__react-router-build-client-route`
    )

    expect(prepare).toHaveBeenCalledTimes(1)
    expect(variant.code).toBe(first.code)

    const changed = await transformRoute(createMdxPlugin(undefined), "# Changed", id)
    const other = await transformRoute(createMdxPlugin({ headingOffset: 1 }), "# Changed", id)

    expect(prepare).toHaveBeenCalledTimes(3)
    expect(changed.code).not.toBe(first.code)
    expect(other.code).not.toBe(changed.code)
  })

  it("caches a route without local images when images are configured", async () => {
    vi.stubEnv("ARDO_CACHE", "true")
    try {
      const renders = countRenders()
      const root = await fs.mkdtemp(path.join(tempDirectory, "images-root-"))
      const entries = path.join(root, "node_modules/.cache/ardo/compiled-route")
      const id = path.join(tempDirectory, "plain.md")
      const prepareImages = vi.fn(async () => ({}))
      const plugins = [0, 1].map(() => createMdxPlugin(undefined, () => ({ prepareImages })))
      for (const plugin of plugins) await resolveConfig(plugin, root)

      const first = await transformRoute(plugins[0]!, "# Plain\n\nNo pictures.", id)
      const second = await transformRoute(plugins[1]!, "# Plain\n\nNo pictures.", id)

      expect(prepareImages).toHaveBeenCalledTimes(2)
      expect(renders()).toBe(1)
      expect(second.code).toBe(first.code)
      expect(await fs.readdir(entries)).toHaveLength(1)
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it("compiles a route with local images on every request and watches its images", async () => {
    vi.stubEnv("ARDO_CACHE", "true")
    try {
      const renders = countRenders()
      const root = await fs.mkdtemp(path.join(tempDirectory, "images-root-"))
      const file = path.join(root, "photo.png")
      const photo: PostImage = {
        alt: "",
        families: [],
        preset: { fallback: "4:3", sizes: "100vw" },
      }
      const imageDependencies = new Set<string>()
      const prepareImages = vi.fn(async () => {
        imageDependencies.add(file)
        return { "./photo.png": photo }
      })
      const plugin = createMdxPlugin(undefined, () => ({ imageDependencies, prepareImages }))
      await resolveConfig(plugin, root)
      const id = path.join(tempDirectory, "photo.md")

      await transformRoute(plugin, "# Photo\n\n![](./photo.png)", id)
      const second = await transformRoute(plugin, "# Photo\n\n![](./photo.png)", id)

      expect(renders()).toBe(2)
      expect(second.code).toContain("_ardoImages")
      expect(watchedFiles).toStrictEqual([file, file])
      expect(await fs.readdir(root)).toStrictEqual([])
    } finally {
      vi.unstubAllEnvs()
    }
  })
})

/** Count how many prepared documents render a module, which parsing alone does not. */
function countRenders(): () => number {
  let renders = 0
  const prepare = CodeCompiler.prototype.prepare
  vi.spyOn(CodeCompiler.prototype, "prepare").mockImplementation(function (
    this: CodeCompiler,
    ...args: Parameters<CodeCompiler["prepare"]>
  ) {
    const prepared = Reflect.apply(prepare, this, args) as ReturnType<CodeCompiler["prepare"]>
    // The prepared document is frozen, so a derived object counts its renders.
    const counted: typeof prepared = Object.create(prepared)
    Object.defineProperty(counted, "renderModule", {
      value(...input: Parameters<typeof prepared.renderModule>) {
        renders++
        return prepared.renderModule(...input)
      },
    })
    return counted
  })
  return () => renders
}

describe("persistent compiled route cache", () => {
  it("keeps highlighted routes and recompiles plain-text fallbacks", async () => {
    vi.stubEnv("ARDO_CACHE", "true")
    vi.spyOn(console, "warn").mockImplementation(vi.fn())
    const root = await fs.mkdtemp(path.join(tempDirectory, "cache-root-"))
    const plugin = createMdxPlugin(undefined)
    await resolveConfig(plugin, root)
    const entries = path.join(root, "node_modules/.cache/ardo/compiled-route")

    await transformRoute(plugin, "```js\nconst a = 1\n```", path.join(tempDirectory, "a.md"))
    expect(await fs.readdir(entries)).toHaveLength(1)
    await transformRoute(plugin, "```notalanguage\nx\n```", path.join(tempDirectory, "b.md"))
    expect(await fs.readdir(entries)).toHaveLength(1)
    vi.unstubAllEnvs()
  })

  it("warns about a failed Mermaid render on every build instead of caching the fallback", async () => {
    vi.stubEnv("ARDO_CACHE", "true")
    const warn = vi.spyOn(console, "warn").mockImplementation(vi.fn())
    try {
      const root = await fs.mkdtemp(path.join(tempDirectory, "mermaid-root-"))
      const entries = path.join(root, "node_modules/.cache/ardo/compiled-route")
      const source = "# Hi\n\n```mermaid\nthis is not ((( a diagram\n```\n"
      const id = path.join(tempDirectory, "a.md")

      for (let build = 0; build < 2; build++) {
        // A fresh module graph empties the in-memory cache, as a new build process does.
        vi.resetModules()
        const plugin = await loadPluginWithMermaid(root)
        warn.mockClear()
        await transformRoute(plugin, source, id)

        expect(warn).toHaveBeenCalledWith(
          expect.stringContaining("Could not render Mermaid diagram"),
          expect.anything()
        )
        expect(await fs.readdir(entries).catch(() => [])).toHaveLength(0)
      }

      const validRoot = await fs.mkdtemp(path.join(tempDirectory, "mermaid-valid-root-"))
      vi.resetModules()
      const validPlugin = await loadPluginWithMermaid(validRoot)
      await transformRoute(validPlugin, "# Hi\n\n```mermaid\ngraph TD\n  A --> B\n```\n", id)

      expect(
        await fs.readdir(path.join(validRoot, "node_modules/.cache/ardo/compiled-route"))
      ).toHaveLength(1)
    } finally {
      vi.unstubAllEnvs()
    }
  })
})

async function loadPluginWithMermaid(root: string): Promise<Plugin> {
  const { createMdxPlugin: createPlugin } = await import("./mdx-plugin")
  const plugin = createPlugin({ mermaid: true })
  await resolveConfig(plugin, root)
  return plugin
}

async function resolveConfig(plugin: Plugin, root: string): Promise<void> {
  const hook =
    typeof plugin.configResolved === "function"
      ? plugin.configResolved
      : plugin.configResolved?.handler
  if (hook == null) throw new Error("The Ferromark plugin has no configResolved hook.")
  await Reflect.apply(hook, {}, [{ root }])
}

async function transformRoute(
  plugin: Plugin,
  source: string,
  id: string
): Promise<{ code: string }> {
  const hook = typeof plugin.transform === "function" ? plugin.transform : plugin.transform?.handler
  if (hook == null) throw new Error("The Ferromark plugin has no transform hook.")
  const result: unknown = await Reflect.apply(
    hook,
    { addWatchFile: (file: string) => watchedFiles.push(file) },
    [source, id]
  )
  if (!isTransformResult(result)) throw new Error("Expected compiled route code.")
  return result
}

function isTransformResult(value: unknown): value is { code: string } {
  return (
    typeof value === "object" && value !== null && "code" in value && typeof value.code === "string"
  )
}
