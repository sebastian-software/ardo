// @vitest-environment jsdom

import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { expect, it, vi } from "vitest"

import type { SearchHeadingsPage, SearchTextShard } from "../../shared/search-text"

import { ArdoPageProvider } from "../../runtime/page"
import { ArdoSearch } from "./Search"

const search = vi.hoisted(() => {
  const resolvers: Array<(shard: { default: SearchTextShard }) => void> = []
  const text = new Promise<{ default: SearchTextShard }>((resolve) => {
    resolvers.push(resolve)
  })
  return {
    loadHeadings: vi.fn(),
    loadText: vi.fn(() => text),
    release: (value: SearchTextShard) => resolvers[0]?.({ default: value }),
  }
})

// 25 pages whose titles match "topic". The text of the last five repeats it, so they rise.
const pages: SearchHeadingsPage[] = Array.from({ length: 25 }, (_unused, index) => [
  `/topics/${index + 1}`,
  `Topic ${index + 1}`,
  "Guide",
  [0, 0, 0],
])
const shard: SearchTextShard = [
  0,
  pages.map((_page, index) => [
    index >= 20 ? " topic topic topic notes" : " plain notes",
    `Notes on topic ${index + 1}`,
  ]),
]

vi.mock("virtual:ardo/search-loaders", () => ({
  default: {
    "": async () => {
      search.loadHeadings()
      return { pages, text: [search.loadText] }
    },
  },
}))

/** The title of the selected result. Refined results add excerpts to the option's text. */
function selectedTitle() {
  const option = screen
    .getAllByRole("option")
    .find((candidate) => candidate.getAttribute("aria-selected") === "true")
  return /Topic \d+/u.exec(option?.textContent ?? "")?.[0]
}

it("shows heading matches first, then refines them in place", async () => {
  render(
    <ArdoPageProvider>
      <ArdoSearch />
    </ArdoPageProvider>
  )
  const input = screen.getByRole("combobox", { name: "Search" })

  // Focus loads the headings only. The text waits for a query.
  fireEvent.focus(input)
  await waitFor(() => expect(search.loadHeadings).toHaveBeenCalledOnce())
  await new Promise((resolve) => {
    setTimeout(resolve, 20)
  })
  expect(search.loadText).not.toHaveBeenCalled()

  // A word only the text contains waits for the text instead of reporting no results.
  fireEvent.change(input, { target: { value: "notes" } })
  await waitFor(() => expect(search.loadText).toHaveBeenCalledOnce())
  expect(screen.getByRole("status").textContent).toBe("Searching…")

  fireEvent.change(input, { target: { value: "topic" } })
  expect(await screen.findByRole("option", { name: "Show more results" })).toBeTruthy()
  fireEvent.click(screen.getByRole("option", { name: "Show more results" }))
  for (let step = 0; step < 4; step++) fireEvent.keyDown(input, { key: "ArrowDown" })
  const selected = selectedTitle()
  expect(selected).toBeDefined()
  expect(screen.getAllByRole("option")).toHaveLength(21)

  search.release(shard)
  const excerpts = await screen.findAllByText("Notes on", { exact: false })
  expect(excerpts.length).toBeGreaterThan(0)

  // The text reorders the results, but the reader's result and the pages shown stay.
  expect(screen.getAllByRole("option")[0].textContent).toMatch(/Topic 2[1-5]/u)
  expect(selectedTitle()).toBe(selected)
  expect(screen.getAllByRole("option").length).toBeGreaterThanOrEqual(21)
})
