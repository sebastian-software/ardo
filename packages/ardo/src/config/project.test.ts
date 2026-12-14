import { describe, expect, it } from "vitest"

import type {
  ArdoPluginOptions,
  CollectionsConfig,
  ContentSourceMapping,
  NativeApiDocsConfig,
} from "./index"
import { defineArdoConfig } from "./project"
import { validateArdoOptionNames } from "./plugin-options"

// These calls are checked by the package typecheck, without executing invalid config.
function checkConfigTypes() {
  // @ts-expect-error Unknown top-level options must not be accepted.
  defineArdoConfig({ title: "Docs", siteurl: "https://docs.example.com" })
  // @ts-expect-error Nested options must retain contextual type checking.
  defineArdoConfig({ title: "Docs", linkCheck: { level: "errors" } })
  // @ts-expect-error Nested option spelling must be checked as well.
  defineArdoConfig({ title: "Docs", brand: { clor: "green" } })
  // @ts-expect-error srcDir was removed; routesDir sets where pages live.
  defineArdoConfig({ title: "Docs", srcDir: "content" })
  // @ts-expect-error head was removed; routes export meta instead.
  defineArdoConfig({ title: "Docs", head: [] })
  defineArdoConfig({ title: "Docs", base: "/docs/", linkCheck: { level: "error" } })
  defineArdoConfig((environment) => ({ base: environment.command === "build" ? "/docs/" : "/" }))
  defineArdoConfig(async (environment) => ({
    base: environment.command === "build" ? "/docs/" : "/",
  }))
  defineArdoConfig(Promise.resolve({ base: "/docs/" }))
  // ardo/config exports the option types that defineArdoConfig accepts.
  const api: NativeApiDocsConfig = { entryPoints: ["./src/index.ts"], tsconfig: "./tsconfig.json" }
  const content: ContentSourceMapping[] = [{ from: "./adr", to: "decisions" }]
  const collections: CollectionsConfig = { recipes: { from: "./recipes", to: "recipes" } }
  const options: ArdoPluginOptions = { title: "Docs", api, content, collections }
  defineArdoConfig(options)
}
void checkConfigTypes

describe("Ardo configuration option names", () => {
  it("reports computed or JavaScript config typos with the correct spelling", () => {
    const config = { title: "Docs", siteurl: "https://docs.example.com" }
    expect(() => validateArdoOptionNames(config)).toThrow('Did you mean "siteUrl"?')
    const linkConfig = { title: "Docs", linkcheck: {} }
    expect(() => validateArdoOptionNames(linkConfig)).toThrow('Did you mean "linkCheck"?')
  })

  it.each([
    [{ brand: { color: "green" } }, "/v6/guide/releases/upgrade-to-v6"],
    [{ typedoc: true }, "/v6/guide/releases/migrate-from-typedoc"],
    [{ srcDir: "content" }, "/v6/guide/configuration#routesdir"],
    [{ head: [] }, "/v6/guide/configuration#head"],
    [{ githubPages: false }, 'Set base: "/repo/"'],
    [{ icons: { source: "./icon.svg" } }, "/v6/guide/theming#colors-logo-and-favicon"],
    [{ icons: true }, "<ArdoRoot icon={icon} />"],
  ])("rejects the removed option %j with a link to its migration", (removed, guide) => {
    const config = { title: "Docs", ...removed } as Parameters<typeof validateArdoOptionNames>[0]
    expect(() => validateArdoOptionNames(config)).toThrow(guide)
  })

  it("accepts current configuration options", () => {
    expect(() =>
      validateArdoOptionNames({
        base: "/docs/",
        linkCheck: { level: "error" },
        api: true,
        icons: false,
      })
    ).not.toThrow()
  })
})
