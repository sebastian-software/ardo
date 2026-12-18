// @vitest-environment jsdom

import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { expect, it, vi } from "vitest"

import type { SearchHeadingsPage, SearchTextShard } from "../../shared/search-text"
import type * as SearchBuilder from "./build-search-index"

import { ArdoPageProvider } from "../../runtime/page"
import { ArdoSearch } from "./Search"

const search = vi.hoisted(() => {
  const opens: Array<() => void> = []
  const headingsGate = new Promise<void>((resolve) => {
    opens.push(resolve)
  })
  return {
    headingsGate,
    openHeadings: () => opens[0]?.(),
    loadText: vi.fn<() => Promise<{ default: SearchTextShard }>>(),
  }
})

// The first index, over the headings, waits until the test lets it finish.
vi.mock("./build-search-index", async (importOriginal) => {
  const original = await importOriginal<typeof SearchBuilder>()
  let builds = 0
  return {
    ...original,
    async buildSearchIndex(...args: Parameters<typeof original.buildSearchIndex>) {
      if (builds++ === 0) await search.headingsGate
      return original.buildSearchIndex(...args)
    },
  }
})

const pages: SearchHeadingsPage[] = [
  ["/guide/install", "Install", "Guide", [0, 0, 0], ["lockfile", "Lockfile", 1]],
  ["/guide/deploy", "Deploy", "Guide", [0, 0, 0]],
]

vi.mock("virtual:ardo/search-loaders", () => ({
  default: { "": async () => ({ pages, text: [search.loadText] }) },
}))

it("keeps a text failure visible, whichever index finishes first, and retries it", async () => {
  search.loadText
    .mockRejectedValueOnce(new Error("Text unavailable"))
    .mockRejectedValueOnce(new Error("Text unavailable again"))
    .mockResolvedValueOnce({
      default: [
        0,
        [
          [" Install once.", "Install once."],
          [" Commit it.", "Commit it."],
          [" Upload the lockfile.", "Upload the lockfile."],
        ],
      ],
    })
  render(
    <ArdoPageProvider>
      <ArdoSearch />
    </ArdoPageProvider>
  )
  const input = screen.getByRole("combobox", { name: "Search" })

  // The text fails while the headings' index is still building, and no heading matches.
  fireEvent.change(input, { target: { value: "upload" } })
  await waitFor(() => expect(search.loadText).toHaveBeenCalledOnce())
  search.openHeadings()
  expect(await screen.findByRole("button", { name: "Reload search" })).toBeTruthy()
  expect(screen.getByRole("status").textContent).toBe(
    "Search could not load. Reload the page to try again."
  )

  // With heading matches, the results stay and a notice offers to load the text again.
  fireEvent.change(input, { target: { value: "lockfile" } })
  expect(await screen.findByRole("button", { name: "Try again" })).toBeTruthy()
  expect(screen.getByText("Some results couldn't load.")).toBeTruthy()
  expect(screen.getByRole("option", { name: /Lockfile/ })).toBeTruthy()
  expect(screen.queryByRole("option", { name: /Deploy/ })).toBeNull()

  // A retry during the pause after typing runs the query in the field, not the one shown.
  fireEvent.change(input, { target: { value: "deploy" } })
  fireEvent.click(screen.getByRole("button", { name: "Try again" }))
  expect(await screen.findByRole("option", { name: /Deploy/ })).toBeTruthy()
  await waitFor(() => expect(screen.queryByText("Some results couldn't load.")).toBeNull())
  expect(screen.queryByRole("option", { name: /Lockfile/ })).toBeNull()
  expect(search.loadText).toHaveBeenCalledTimes(3)
})
