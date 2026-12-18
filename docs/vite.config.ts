import { palamedes } from "@palamedes/vite-plugin"

import { createRequire } from "node:module"
import path from "node:path"

import type { Plugin } from "vite"

import { defineConfig } from "ardo/vite"
import { ardo } from "ardo/vite"

import { localizedGuides } from "./localized-guides.ts"

import { palamedesMdxExamples } from "./palamedes-mdx.ts"

import { fetchNpmFacts } from "./app/home/npm-facts.ts"

// Ardo's dev server only serves files inside the docs folder. In this pnpm
// workspace the home page fonts resolve to the shared store at the repository
// root, so their packages are allowed explicitly.
const require = createRequire(import.meta.url)
const fontPackages = [
  "@fontsource-variable/bricolage-grotesque",
  "@fontsource-variable/caveat",
  "@fontsource-variable/figtree",
].map((name) => path.dirname(require.resolve(`${name}/package.json`)))

/**
 * Fetch the package's npm facts once per build or dev server, so the
 * prerendered home page and its hydration see the same numbers.
 */
function npmFacts(name: string): Plugin {
  const id = "virtual:docs/npm-facts"
  let facts: ReturnType<typeof fetchNpmFacts> | undefined
  return {
    name: "docs:npm-facts",
    resolveId(source) {
      return source === id ? `\0${id}` : undefined
    },
    async load(source) {
      if (source !== `\0${id}`) return undefined
      facts ??= fetchNpmFacts(name)
      return `export default ${JSON.stringify(await facts)}`
    },
  }
}

export default defineConfig({
  server: { fs: { allow: fontPackages } },
  // The browser imports these only from compiled catalogs, which the dependency scan does not
  // see. Prebundle them up front so a cold dev server does not re-optimize mid-session and
  // answer the open page with "Outdated Optimize Dep".
  optimizeDeps: {
    include: [
      "@palamedes/core",
      "@palamedes/core/compiled",
      "@palamedes/react/compiled",
      "@palamedes/runtime",
      "@palamedes/runtime/internal",
    ],
  },
  // The server hook is loaded after route discovery. Prebundle its Palamedes
  // imports up front so the first render keeps one React module graph.
  ssr: {
    optimizeDeps: {
      include: [
        "@palamedes/core",
        "@palamedes/core/compiled",
        "@palamedes/react/compiled",
        "@palamedes/runtime",
        "@palamedes/runtime/server",
        "@palamedes/vite-plugin/delivery",
      ],
    },
  },
  plugins: [
    localizedGuides(),
    npmFacts("ardo"),
    ...palamedesMdxExamples(
      palamedes({
        exclude: [/node_modules/u, /\/app\/routes\/.*\.mdx$/u],
        failOnMissing: true,
        includeSourceMetadata: false,
      })
    ),
    ardo({
      title: "Ardo",
      description:
        "React docs, baked into plain HTML. Ardo is a static site generator for React projects: guides in Markdown and MDX, an API reference read from your TypeScript, and search, all prerendered at build time.",
      siteUrl: "https://ardo-docs.dev",
      // Every page shares the social card unless its frontmatter or post sets its own image.
      metadata: { image: "/social-card.png" },
      // GitHub Pages redirects /guide to /guide/, so canonical and sitemap URLs use that spelling.
      trailingSlash: true,
      seo: {
        llms: {
          details:
            "Start with [Agent Instructions](https://ardo-docs.dev/v7/en/guide/agent-instructions.md) for setup, adoption, or upgrades. The guide points to the version-matched Basic example and `ardo add` recipes.",
          sections: ["guide", "api-reference"],
        },
        // Publish the repository's agent skills at /.well-known/agent-skills/.
        agentSkills: { directory: "../skills" },
      },
      navigation: { viewTransitions: true, speculation: "prerender", prefetchNavigation: true },
      images: { placeholder: true },
      publication: {
        from: "posts",
        name: "Ardo News",
        authors: {
          swernerx: {
            name: "Sebastian Werner",
            url: "https://github.com/swernerx",
          },
        },
      },
      i18n: {
        defaultLocale: "en",
        redirectUnlocalized: true,
        locales: [
          { id: "en", label: "English" },
          { id: "de", label: "Deutsch" },
          { id: "fr", label: "Français" },
          { id: "es", label: "Español" },
        ],
      },
      versioning: {
        current: "v7",
        directories: ["guide", "api-reference"],
        versions: [
          { id: "v7", label: "7.x", path: "/v7/", locales: ["en", "de", "fr", "es"] },
          { id: "v6", label: "6.x", path: "/v6/", locales: ["en", "de", "fr", "es"] },
          { id: "v5", label: "5.x", path: "/v5/", locales: [] },
          { id: "v4", label: "4.x", path: "/v4/", locales: [], llms: false },
          { id: "v3", label: "3.x", path: "/v3/", locales: [], llms: false },
        ],
      },

      // Native TypeScript API documentation
      api: ["en", "de", "fr", "es"].map((locale) => ({
        out: `${locale}/api-reference`,
        // Import paths make every page show its import line.
        entryPoints: {
          "ardo/ui": "../packages/ardo/src/ui/index.ts",
          "ardo/runtime": "../packages/ardo/src/runtime/index.ts",
          "ardo/config": "../packages/ardo/src/config/public.ts",
          "ardo/vite": "../packages/ardo/src/vite/index.ts",
          "ardo/theme": "../packages/ardo/src/ui/theme/index.ts",
          "ardo/icons": "../packages/ardo/src/icons/index.ts",
          "ardo/mdx-provider": "../packages/ardo/src/mdx/provider.tsx",
          "ardo/api": "../packages/ardo/src/api/index.ts",
        },
        tsconfig: "../packages/ardo/tsconfig.api.json",
      })),

      markdown: {
        headingAttributes: true,
        lineNumbers: false,
        mermaid: true,
        toc: {
          level: [2, 3],
        },
      },
    }),
  ],
})
