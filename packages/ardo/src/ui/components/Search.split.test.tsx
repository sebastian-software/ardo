// @vitest-environment jsdom

import { fireEvent, render, screen } from "@testing-library/react"
import { expect, it, vi } from "vitest"

import type { SearchHeadingsPage, SearchTextShard } from "../../shared/search-text"

import { ArdoPageProvider } from "../../runtime/page"
import { ArdoSearch } from "./Search"

const text = vi.hoisted(() => {
  const resolvers: Array<(shard: { default: SearchTextShard }) => void> = []
  const promise = new Promise<{ default: SearchTextShard }>((resolve) => {
    resolvers.push(resolve)
  })
  return {
    loaded: promise,
    release: (value: SearchTextShard) => resolvers[0]?.({ default: value }),
  }
})

const pages: SearchHeadingsPage[] = [
  ["/guide/install", "Install", "Guide", [0, 0, 0], ["lockfile", "Lockfile", 1]],
  ["/guide/deploy", "Deploy", "Guide", [0, 0, 0]],
]

vi.mock("virtual:ardo/search-loaders", () => ({
  default: { "": async () => ({ pages, text: [() => text.loaded] }) },
}))

it("shows heading matches while the text loads, then refines them", async () => {
  render(
    <ArdoPageProvider>
      <ArdoSearch />
    </ArdoPageProvider>
  )
  const input = screen.getByRole("combobox", { name: "Search" })
  fireEvent.change(input, { target: { value: "lockfile" } })
  expect(await screen.findByRole("option", { name: /Lockfile/ })).toBeTruthy()
  expect(screen.queryByRole("option", { name: /Deploy/ })).toBeNull()

  // A word only the text contains waits for the text instead of reporting no results.
  fireEvent.change(input, { target: { value: "upload" } })
  fireEvent.keyDown(input, { key: "ArrowDown" })
  expect(screen.getByRole("status").textContent).toBe("Searching…")

  text.release([
    0,
    [
      [" Install once.", "Install once."],
      [" Commit it.", "Commit it."],
      [" Upload the lockfile.", "Upload the lockfile."],
    ],
  ])
  const deploy = await screen.findByRole("option", { name: /Deploy/ })
  expect(deploy.textContent).toContain("Upload the lockfile.")
})
