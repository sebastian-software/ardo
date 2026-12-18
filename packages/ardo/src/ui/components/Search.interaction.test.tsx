// @vitest-environment jsdom

import { fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import MiniSearch from "minisearch"
import { describe, expect, it, vi } from "vitest"

import type * as pageContext from "../../runtime/page-context"
import type * as searchIndexModule from "./search-index"

import { ArdoPageProvider } from "../../runtime/page"
import { navigateTo } from "../../runtime/page-context"
import { ArdoRoutePathsContext } from "../../runtime/route-paths"
import { ArdoSiteConfigProvider } from "../../runtime/hooks"
import { resolveArdoLabels } from "../labels"
import { ArdoSearch } from "./Search"
import { loadSearchHeadings, loadSearchIndexes } from "./search-index"
import { consumeSearchRecoveryQuery, reloadSearch } from "./search-recovery"

vi.mock("./search-recovery", () => ({
  consumeSearchRecoveryQuery: vi.fn(),
  reloadSearch: vi.fn(),
}))

vi.mock("./search-index", async (importOriginal) => {
  const original = await importOriginal<typeof searchIndexModule>()
  return {
    ...original,
    loadSearchHeadings: vi.fn(original.loadSearchHeadings),
    loadSearchIndexes: vi.fn(original.loadSearchIndexes),
  }
})

vi.mock("../../runtime/page-context", async (importOriginal) => ({
  ...(await importOriginal<typeof pageContext>()),
  navigateTo: vi.fn<(href: string) => void>(),
}))

vi.mock("virtual:ardo/search-index", () => ({
  default: [
    {
      id: "getting-started",
      title: "Getting Started",
      content: "Install dependencies and run the development server.",
      path: "/guide/getting-started",
      section: "Guide",
    },
    {
      id: "release",
      title: "Release 6.0",
      content: "Release notes for the new version.",
      path: "/guide/release-6.0",
    },
    {
      id: "api",
      title: "API Reference",
      content: "Generated API documentation.",
      path: "/api",
      section: "Reference",
    },
  ],
}))

function renderSearch() {
  render(
    <ArdoPageProvider base="/docs/">
      <ArdoSearch />
    </ArdoPageProvider>
  )
}

describe("ArdoSearch interactions", () => {
  it("preserves a failed query when requesting a reload with localized recovery labels", async () => {
    const user = userEvent.setup()
    vi.mocked(loadSearchHeadings).mockRejectedValueOnce(new Error("Prefetch unavailable"))
    const unavailable = Promise.reject(new Error("Request unavailable"))
    unavailable.catch(vi.fn())
    vi.mocked(loadSearchIndexes).mockReturnValueOnce({ first: unavailable, complete: unavailable })
    render(
      <ArdoPageProvider>
        <ArdoSiteConfigProvider
          value={{
            labels: resolveArdoLabels({
              search: {
                loadError: "Search is temporarily unavailable.",
                retry: "Reload documentation search",
              },
            }),
          }}
        >
          <ArdoSearch />
        </ArdoSiteConfigProvider>
      </ArdoPageProvider>
    )
    const input = screen.getByRole("combobox", { name: "Search" })
    await user.click(input)
    fireEvent.change(input, { target: { value: "install" } })

    expect(screen.getByRole("status").textContent).toBe("Searching…")
    expect(await screen.findByRole("button", { name: "Reload documentation search" })).toBeTruthy()
    expect(screen.getByRole("status").textContent).toBe("Search is temporarily unavailable.")
    expect(input.getAttribute("value")).toBe("install")
    expect(screen.queryByText(/No results found/)).toBeNull()

    await user.click(screen.getByRole("button", { name: "Reload documentation search" }))
    expect(reloadSearch).toHaveBeenCalledWith("install")
  })

  it("restores the query and input focus after search reloads", async () => {
    const rect = new DOMRect(0, 0, 300, 40)
    const bounds = Object.assign([rect], { item: () => rect })
    const visibleInput = vi.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue(bounds)
    vi.mocked(consumeSearchRecoveryQuery).mockReturnValueOnce("install")
    renderSearch()

    expect(await screen.findByRole("option", { name: /Getting Started/ })).toBeTruthy()
    const input = screen.getByRole("combobox", { name: "Search" })
    expect(input.getAttribute("value")).toBe("install")
    expect(document.activeElement).toBe(input)
    visibleInput.mockRestore()
  })

  it("focuses the search input when autoFocus is enabled", async () => {
    const user = userEvent.setup()
    render(
      <ArdoPageProvider>
        <ArdoSearch autoFocus />
      </ArdoPageProvider>
    )

    await user.keyboard("install")

    expect(await screen.findByRole("option", { name: /Getting Started/ })).toBeTruthy()
  })

  it("opens results, supports keyboard selection, and navigates on Enter", async () => {
    const user = userEvent.setup()
    renderSearch()

    await user.type(screen.getByRole("combobox", { name: "Search" }), "install")

    expect(await screen.findByRole("option", { name: /Getting Started/ })).toBeTruthy()

    await user.keyboard("{Enter}")

    expect(vi.mocked(navigateTo)).toHaveBeenCalledWith("/docs/guide/getting-started/")
  })

  it("ignores Enter while an input method composes text", async () => {
    const user = userEvent.setup()
    renderSearch()
    const input = screen.getByRole("combobox", { name: "Search" })
    await user.type(input, "install")
    expect(await screen.findByRole("option", { name: /Getting Started/ })).toBeTruthy()
    vi.mocked(navigateTo).mockClear()

    fireEvent.keyDown(input, { key: "Enter", isComposing: true })
    fireEvent.keyDown(input, { key: "Enter", keyCode: 229 })

    expect(vi.mocked(navigateTo)).not.toHaveBeenCalled()
    expect(screen.getByRole("listbox", { name: "Search results" })).toBeTruthy()
  })

  it("uses the same dotted page URL for Enter and result links", async () => {
    const user = userEvent.setup()
    render(
      <ArdoRoutePathsContext value={new Set(["/guide/release-6.0"])}>
        <ArdoPageProvider base="/project/v6/">
          <ArdoSearch />
        </ArdoPageProvider>
      </ArdoRoutePathsContext>
    )
    await user.type(screen.getByRole("combobox", { name: "Search" }), "release")
    const result = await screen.findByRole("option", { name: /Release 6.0/ })
    const href = "/project/v6/guide/release-6.0/"
    expect(result.getAttribute("href")).toBe(href)
    await user.keyboard("{Enter}")
    expect(vi.mocked(navigateTo)).toHaveBeenCalledWith(href)
  })

  it("closes the popover on Escape", async () => {
    const user = userEvent.setup()
    renderSearch()

    await user.type(screen.getByRole("combobox", { name: "Search" }), "api")
    expect(await screen.findByRole("listbox", { name: "Search results" })).toBeTruthy()

    await user.keyboard("{Escape}")

    expect(screen.queryByRole("listbox", { name: "Search results" })).toBeNull()
  })

  it("keeps focus on Escape and clears the field on a second Escape", async () => {
    const user = userEvent.setup()
    renderSearch()
    const input = screen.getByRole("combobox", { name: "Search" })

    await user.type(input, "api")
    expect(await screen.findByRole("listbox", { name: "Search results" })).toBeTruthy()

    await user.keyboard("{Escape}")
    expect(screen.queryByRole("listbox", { name: "Search results" })).toBeNull()
    expect(document.activeElement).toBe(input)
    expect(input.getAttribute("value")).toBe("api")

    await user.keyboard("{Escape}")
    expect(document.activeElement).toBe(input)
    expect(input.getAttribute("value")).toBe("")
  })

  it("keeps showing results while the next query runs once the index has loaded", async () => {
    const user = userEvent.setup()
    renderSearch()
    const input = screen.getByRole("combobox", { name: "Search" })
    await user.type(input, "instal")
    expect(await screen.findByRole("option", { name: /Getting Started/ })).toBeTruthy()

    fireEvent.change(input, { target: { value: "install" } })

    // No await: the earlier results stay on screen while the next query waits for a pause.
    expect(screen.getByRole("option", { name: /Getting Started/ })).toBeTruthy()
    expect(screen.getByRole("status").textContent).not.toBe("Searching…")
  })

  it("runs one query once the reader pauses typing", async () => {
    const user = userEvent.setup()
    renderSearch()
    const input = screen.getByRole("combobox", { name: "Search" })
    await user.type(input, "api")
    expect(await screen.findByRole("option", { name: /API Reference/ })).toBeTruthy()
    const search = vi.spyOn(MiniSearch.prototype, "search")

    for (const value of ["r", "re", "rel", "rele", "release"]) {
      fireEvent.change(input, { target: { value } })
    }

    expect(search).not.toHaveBeenCalled()
    expect(await screen.findByRole("option", { name: /Release 6.0/ })).toBeTruthy()
    expect(search).toHaveBeenCalledTimes(1)
    expect(search).toHaveBeenCalledWith("release", expect.anything())
    search.mockRestore()
  })

  it("acts on the typed query when Enter follows the last keystroke at once", async () => {
    const user = userEvent.setup()
    renderSearch()
    const input = screen.getByRole("combobox", { name: "Search" })
    await user.type(input, "api")
    expect(await screen.findByRole("option", { name: /API Reference/ })).toBeTruthy()
    vi.mocked(navigateTo).mockClear()

    fireEvent.change(input, { target: { value: "install" } })
    fireEvent.keyDown(input, { key: "Enter" })

    expect(vi.mocked(navigateTo)).toHaveBeenCalledWith("/docs/guide/getting-started/")
  })
})
