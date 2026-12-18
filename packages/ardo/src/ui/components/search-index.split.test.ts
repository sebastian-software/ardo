import { expect, it, vi } from "vitest"

import type { SearchHeadingsPage, SearchTextShard } from "../../shared/search-text"

import { getLoadedSearchIndex, loadSearchIndex, loadSearchIndexes } from "./search-index"

const text = vi.hoisted(() => {
  const resolvers: Array<(shard: { default: SearchTextShard }) => void> = []
  const promise = new Promise<{ default: SearchTextShard }>((resolve) => {
    resolvers.push(resolve)
  })
  return {
    load: vi.fn(() => promise),
    release: (value: SearchTextShard) => resolvers[0]?.({ default: value }),
  }
})

const pages: SearchHeadingsPage[] = [
  ["/guide/install", "Install", "Guide", [0, 0, 0], ["pnpm", "Using pnpm", 1]],
]

vi.mock("virtual:ardo/search-loaders", () => ({
  default: { "": async () => ({ pages, text: [text.load] }) },
}))

it("answers from titles and headings first, then from the full text", async () => {
  const { first, complete } = loadSearchIndexes()
  const headings = await first

  expect(getLoadedSearchIndex()).toStrictEqual({ index: headings, complete: false })
  expect(headings.search("pnpm").map(({ path }) => path)).toStrictEqual(["/guide/install#pnpm"])
  expect(headings.search("lockfile")).toStrictEqual([])
  expect(text.load).toHaveBeenCalledOnce()

  text.release([
    0,
    [
      [" Add Ardo to a project.", [8, 30]],
      [" Keep the lockfile.", "Keep the lockfile."],
    ],
  ])
  const index = await complete

  expect(getLoadedSearchIndex()).toStrictEqual({ index, complete: true })
  expect(await loadSearchIndex()).toBe(index)
  const [hit] = index.search("lockfile")
  expect(hit).toMatchObject({
    path: "/guide/install#pnpm",
    title: "Using pnpm",
    pageTitle: "Install",
    excerpt: "Keep the lockfile.",
  })
  expect(index.search("project")[0]).toMatchObject({ excerpt: "Add Ardo to a project." })
})
