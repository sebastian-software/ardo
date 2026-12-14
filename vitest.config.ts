import { fileURLToPath } from "node:url"

import { vanillaExtractPlugin } from "@vanilla-extract/vite-plugin"
import { defineConfig } from "vitest/config"

export default defineConfig({
  plugins: [vanillaExtractPlugin()],
  resolve: {
    alias: {
      "virtual:ardo/generated-sidebars": fileURLToPath(
        new URL("./tests/mocks/generated-sidebars.ts", import.meta.url)
      ),
      "virtual:ardo/search-loaders": fileURLToPath(
        new URL("./tests/mocks/search-loaders.ts", import.meta.url)
      ),
      "virtual:ardo/markdown-pages": fileURLToPath(
        new URL("./tests/mocks/markdown-pages.ts", import.meta.url)
      ),
      "virtual:ardo/search-index": fileURLToPath(
        new URL("./tests/mocks/search-index.ts", import.meta.url)
      ),
    },
  },
  test: {
    globals: true,
    environment: "node",
    fileParallelism: true,
    setupFiles: ["./vitest.setup.ts"],
    // Unit tests never write a persistent build cache; its own tests turn it on.
    env: { ARDO_CACHE: "false" },
    include: ["packages/**/*.test.ts", "packages/**/*.test.tsx", "scripts/**/*.test.ts"],
    exclude: ["**/node_modules/**"],
    coverage: {
      provider: "v8",
      reporter: ["text", "json", "html"],
      include: ["packages/ardo/src/**/*.{ts,tsx}"],
      exclude: ["**/*.test.{ts,tsx}"],
      // A few points below measured coverage so ordinary changes don't flake the gate.
      thresholds: {
        branches: 77,
        functions: 86,
        lines: 85,
        statements: 83,
      },
    },
  },
})
