import MiniSearch from "minisearch"
import { describe, expect, it, vi } from "vitest"

import { buildSearchIndex } from "./build-search-index"
import {
  loadSearchIndex,
  searchDocumentation,
  searchIndexOptions,
  typedSearchOptions,
} from "./search-index"

vi.mock("virtual:ardo/search-index", () => ({
  default: [{ id: "guide", title: "Guide", content: "Install Ardo", path: "/guide" }],
}))

const docs = [
  { id: "install", title: "Install", content: "Install Ardo with pnpm", path: "/install" },
  { id: "go", title: "Go", content: "Go modules", path: "/go" },
  { id: "config", title: "配置文件", content: "配置文件说明", path: "/zh/config" },
].map((doc) => ({ pageTitle: doc.title, excerpt: "", ...doc }))

/** A clock where every reading is 10 ms later, longer than one indexing slice. */
function mockSlowClock() {
  let now = 0
  return vi.spyOn(performance, "now").mockImplementation(() => {
    now += 10
    return now
  })
}

function paths(hits: Array<Record<string, unknown>>) {
  return hits.map((hit) => hit.path)
}

it("retries failed search initialization and shares the successfully loaded index", async () => {
  const add = vi.spyOn(MiniSearch.prototype, "add")
  add.mockImplementationOnce(() => {
    throw new Error("Index unavailable")
  })

  await expect(loadSearchIndex()).rejects.toThrow("Index unavailable")
  const index = await loadSearchIndex()

  expect(index.search("install")[0]?.path).toBe("/guide")
  expect(await loadSearchIndex()).toBe(index)
  expect(add).toHaveBeenCalledTimes(2)
  add.mockRestore()
})

describe("buildSearchIndex", () => {
  it("indexes in slices and yields between them", async () => {
    // Every record takes longer than a slice, so each one gets its own task.
    const clock = mockSlowClock()
    const timeout = vi.spyOn(globalThis, "setTimeout")

    const index = await buildSearchIndex(docs, searchIndexOptions)

    expect(timeout).toHaveBeenCalledTimes(docs.length - 1)
    expect(index.documentCount).toBe(docs.length)
    expect(paths(index.search("pnpm"))).toStrictEqual(["/install"])
    clock.mockRestore()
    timeout.mockRestore()
  })

  it("prefers scheduler.yield when the browser has it", async () => {
    const schedulerYield = vi.fn(() => Promise.resolve())
    vi.stubGlobal("scheduler", { yield: schedulerYield })
    const clock = mockSlowClock()

    await buildSearchIndex(docs, searchIndexOptions)

    expect(schedulerYield).toHaveBeenCalledTimes(docs.length - 1)
    clock.mockRestore()
    vi.unstubAllGlobals()
  })
})

describe("typedSearchOptions", () => {
  it("matches whole words for one- and two-letter terms", async () => {
    const index = await buildSearchIndex(docs, searchIndexOptions)

    expect(paths(index.search("in", typedSearchOptions))).toStrictEqual([])
    expect(paths(index.search("go", typedSearchOptions))).toStrictEqual(["/go"])
  })

  it("keeps prefix and typo matching from the third letter on", async () => {
    const index = await buildSearchIndex(docs, searchIndexOptions)

    for (const query of ["ins", "instal", "instll", "go ins"]) {
      expect(paths(index.search(query, typedSearchOptions))).toStrictEqual(
        paths(index.search(query))
      )
    }
    expect(paths(index.search("instll", typedSearchOptions))).toContain("/install")
  })

  it("keeps prefix matching for short ideographic terms", async () => {
    const index = await buildSearchIndex(docs, searchIndexOptions)

    expect(paths(index.search("配置", typedSearchOptions))).toStrictEqual(["/zh/config"])
  })
})

describe("searchDocumentation", () => {
  it("finds version for transposed letters and callouts for common synonyms", async () => {
    const index = await buildSearchIndex(
      [
        { id: "version", title: "Version", content: "Versioning model", path: "/guide#version" },
        { id: "callouts", title: "Callouts", content: "Callout boxes", path: "/guide#callouts" },
        { id: "side", title: "Side", content: "Side menu", path: "/guide#side" },
      ].map((doc) => ({ pageTitle: "Guide", excerpt: "", ...doc })),
      searchIndexOptions
    )

    for (const query of ["verison", "versoin", "vesion"]) {
      expect(paths(searchDocumentation(index, query))).toStrictEqual(["/guide#version"])
    }
    for (const query of ["admonition", "admonitions", "aside", "asides"]) {
      expect(paths(searchDocumentation(index, query))).toStrictEqual(["/guide#callouts"])
    }
  })

  it("ranks guide prose above otherwise equally scored table content", async () => {
    const doc = { title: "Dark mode", content: "Dark mode", pageTitle: "Theme", excerpt: "" }
    const index = await buildSearchIndex(
      [
        { ...doc, id: "api", path: "/api#props", table: true },
        { ...doc, id: "guide", path: "/guide#theme" },
      ],
      searchIndexOptions
    )

    expect(paths(searchDocumentation(index, "dark mode"))).toStrictEqual([
      "/guide#theme",
      "/api#props",
    ])
  })
})
