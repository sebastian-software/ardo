import { defineConfig, devices } from "@playwright/test"
import path from "node:path"

const repositoryRoot = path.resolve(import.meta.dirname, "../../..")
const usePreview = process.env.ARDO_EXAMPLE_BROWSER_SERVER === "preview"
const isCi = process.env.CI === "true"
const sites = [
  {
    name: "basic",
    directory: "examples/basic",
    port: usePreview ? 4175 : 4174,
    testMatch: "basic.spec.ts",
  },
  {
    name: "runtime",
    directory: "tests/fixtures/runtime",
    port: usePreview ? 4177 : 4176,
    testMatch: "runtime-counter.spec.ts",
  },
  {
    // An overlay without its own dependencies; the launcher serves a temporary copy.
    name: "custom-shell",
    fixture: "custom-shell",
    port: usePreview ? 4179 : 4178,
    testMatch: "custom-shell.spec.ts",
  },
  {
    // English and Arabic route trees in place of Basic's, on Basic's default root.
    name: "rtl",
    fixture: "rtl",
    options: "replace-routes",
    port: usePreview ? 4181 : 4180,
    testMatch: "rtl.spec.ts",
    readyPath: "/en/",
  },
  {
    // OpenAPI generation has its own non-localized fixture.
    name: "openapi",
    fixture: "openapi",
    port: usePreview ? 4183 : 4182,
    testMatch: "openapi.spec.ts",
    readyPath: "/api/endpoints/get-pets/",
  },
]

export default defineConfig({
  testDir: ".",
  fullyParallel: true,
  forbidOnly: isCi,
  retries: isCi ? 2 : 0,
  reporter: "list",
  use: { trace: "on-first-retry" },
  projects: sites.map((site) => ({
    name: `${site.name}-${usePreview ? "preview" : "dev"}`,
    testMatch: site.testMatch,
    use: { ...devices["Desktop Chrome"], baseURL: `http://127.0.0.1:${site.port}` },
  })),
  webServer: sites.map((site) => ({
    command:
      "fixture" in site
        ? `node tests/e2e/examples/serve-fixture.ts ${site.fixture} ${usePreview ? "preview" : "dev"} ${site.port}${"options" in site ? ` ${site.options}` : ""}`
        : `${usePreview ? "pnpm --config.verifyDepsBeforeRun=false exec ardo build && " : ""}pnpm --config.verifyDepsBeforeRun=false exec ardo ${usePreview ? "preview" : "dev"} --host 127.0.0.1 --port ${site.port} --strictPort`,
    cwd: "fixture" in site ? repositoryRoot : path.join(repositoryRoot, site.directory),
    url: `http://127.0.0.1:${site.port}${"readyPath" in site ? site.readyPath : ""}`,
    reuseExistingServer: !isCi,
    timeout: 180_000,
  })),
})
