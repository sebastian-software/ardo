import fs from "node:fs"
import module from "node:module"
import path from "node:path"
import url from "node:url"

import { vanillaExtractPlugin } from "@vanilla-extract/rollup-plugin"
import { defineConfig } from "tsdown"

import { uiStylesPlugin } from "./ui-styles-plugin.ts"

// rolldown-plugin-dts only picks the native generator for TypeScript 7.0, so
// point it at the tsgo binary of the installed TypeScript 7.1 instead of
// letting it fall back to the JavaScript compiler API that TypeScript 7 removed.
const typescriptRoot = path.dirname(
  module.createRequire(import.meta.url).resolve("typescript/package.json")
)
const nodeModules = { fs, module, path, url }
const { default: getTsgoPath } = (await import(
  url.pathToFileURL(path.join(typescriptRoot, "lib/getExePath.js")).href
)) as { default: (modules: typeof nodeModules) => string }

// The built-in MDX components, which `ardo/mdx-provider` and `ardo/ui` both export, and the
// helpers only they use.
const MDX_COMPONENTS = [
  "code-block-classes",
  "collapsible-panel",
  "CopyButton",
  "disclosure",
  "tab-sync",
  "Accordion",
  "Badge",
  "Banner",
  "Card",
  "CodeBlock",
  "CompareSlider",
  "Container",
  "Embed",
  "FileTree",
  "Icon",
  "PackageManagers",
  "Steps",
  "Tabs",
]
const MDX_COMPONENT_MODULE = new RegExp(
  `[\\\\/]src[\\\\/]ui[\\\\/]components[\\\\/](${MDX_COMPONENTS.join("|")})(?:\\.css)?\\.tsx?$`,
  "u"
)
// The documentation page around Markdown content, which only Markdown routes render: the MDX
// wrapper reaches it through `ardo/mdx-provider`. In one file of its own, a page without Markdown,
// such as a custom home page, doesn't load it.
const DOC_PAGE_MODULE =
  /[\\/]src[\\/]ui[\\/](?:DocPage|Content|Toc|dom-toc|toc-navigation|ArticleMeta|Breadcrumb|PageActions|page-meta|PostContent)(?:\.css)?\.tsx?$/u

const ROUTE_UI_MODULE =
  /[\\/]src[\\/]ui[\\/](?:components[\\/])?(PostImage|Posts|PostNavigation|publication-tags-context|HomePage|Hero|Features)(?:\.css)?\.tsx?$/u
// Helpers that only one of those modules uses travel in its file.
const ROUTE_UI_HELPER = /[\\/]src[\\/]publication[\\/]tags\.ts$/u

function routeUiChunk(id: string): string | null {
  if (ROUTE_UI_HELPER.test(id)) return "Posts"
  return ROUTE_UI_MODULE.exec(id)?.[1] ?? null
}

export default defineConfig({
  entry: {
    index: "src/index.ts",
    "config/index": "src/config/public.ts",
    "vite/index": "src/vite/index.ts",
    "runtime/index": "src/runtime/index.ts",
    "ui/index": "src/ui/index.ts",
    "icons/index": "src/icons/index.ts",
    "api/index": "src/api/index.ts",
    "mdx/provider": "src/mdx/provider.tsx",
    "theme/index": "src/ui/theme/index.ts",
    "ui/styles": "src/ui/styles.css.ts",
    "cli/index": "src/cli/index.ts",
    "react/index": "src/react/index.ts",
    "react/jsx-runtime": "src/react/jsx-runtime.ts",
    "react/jsx-dev-runtime": "src/react/jsx-dev-runtime.ts",
    "react-dom/index": "src/react-dom/index.ts",
    "react-dom/client": "src/react-dom/client.ts",
    "react-dom/server": "src/react-dom/server.ts",
    "react-dom/static": "src/react-dom/static.ts",
    "entries/client": "src/entries/client.tsx",
    "entries/server": "src/entries/server.tsx",
  },
  format: ["esm"],
  dts: { generator: "tsgo", tsgo: { path: getTsgoPath(nodeModules) } },
  sourcemap: true,
  clean: true,
  fixedExtension: false,
  outExtensions: () => ({
    js: ".js",
    dts: ".d.ts",
  }),
  deps: {
    neverBundle: [
      "@sebastian-software/app-tracking",
      "react",
      "react-dom",
      "react/jsx-runtime",
      "vite",
      /^@typescript\/native(?:\/|$)/,
      "tailwindcss",
      /^virtual:ardo\//,
    ],
  },
  // Groups without `includeDependenciesRecursively` require this. An entry would gain internal
  // exports only if a group's chunk imported code that lives in the entry; the groups capture
  // modules that `ardo/mdx-provider` reaches too, so their dependencies sit in shared chunks.
  inputOptions: { preserveEntrySignatures: "allow-extension" },
  outputOptions: {
    codeSplitting: {
      // Each built-in MDX component gets its own file, with its stylesheet module. A site's
      // bundler can only split code between files, so without this they shared one chunk with
      // the page shell, and every page loaded all of them. Generated routes import only the ones
      // their page uses. Dependencies stay in the shared chunks the default splitting makes:
      // `ardo/mdx-provider` reaches every component too, so none of them lands in an entry.
      groups: [
        {
          name: (id) => MDX_COMPONENT_MODULE.exec(id)?.[1] ?? null,
          test: MDX_COMPONENT_MODULE,
          includeDependenciesRecursively: false,
        },
        { name: "DocPage", test: DOC_PAGE_MODULE, includeDependenciesRecursively: false },
        // Parts of `ardo/ui` that only some routes render: images, posts, and home pages. In the
        // `ardo/ui` file itself they would load with every page of a site that uses them once.
        {
          name: routeUiChunk,
          test: (id) => routeUiChunk(id) !== null,
          includeDependenciesRecursively: false,
        },
      ],
    },
  },
  plugins: [
    vanillaExtractPlugin({
      identifiers: "short",
    }) as any,
    uiStylesPlugin(),
  ],
})
