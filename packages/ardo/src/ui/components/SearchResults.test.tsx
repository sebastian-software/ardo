// @vitest-environment jsdom

import { cleanup, render, screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { defaultArdoLabels } from "../labels"
import { groupSearchMatches } from "./search-result-text"
import { SearchResults } from "./SearchResults"

afterEach(cleanup)

function renderResults(raw: Array<Record<string, unknown>>, total = raw.length) {
  return render(
    <SearchResults
      getOptionId={(id) => id}
      labels={defaultArdoLabels.search}
      listboxId="search-results"
      escapeHintId="search-escape"
      onClose={() => void 0}
      onShowMore={() => void 0}
      query="param"
      results={groupSearchMatches(raw)}
      total={total}
      selectedIndex={0}
    />
  )
}

describe("SearchResults", () => {
  it("renders the empty state outside the live status node and listbox", () => {
    renderResults([])

    const status = screen.getByRole("status")
    expect(status.getAttribute("aria-live")).toBe("polite")
    expect(status.textContent).toBe('No results found for "param"')
    const listbox = screen.getByRole("listbox")
    expect(listbox.children).toHaveLength(0)
    expect(screen.getByText("Try a different spelling or fewer words.")).toBeTruthy()
  })

  it("groups by page and highlights query matches near the excerpt window", () => {
    const view = renderResults(
      [
        {
          id: "defineconfig#parameters",
          title: "Parameters",
          pageTitle: "defineConfig",
          section: "API Reference",
          path: "/api/defineconfig#parameters",
          excerpt: `${"word ".repeat(60)}Parameter names and defaults. ${"word ".repeat(60)}`,
          terms: ["parameters", "parameter"],
        },
        { id: "guide", title: "Guide", path: "/guide" },
        {
          id: "defineconfig",
          title: "defineConfig",
          path: "/api/defineconfig",
          section: "API Reference",
        },
      ],
      13
    )

    const apiGroup = screen.getByRole("group", { name: "defineConfig · API Reference" })
    expect(
      within(apiGroup)
        .getAllByRole("option")
        .map((option) => option.getAttribute("href"))
    ).toStrictEqual(["/api/defineconfig/", "/api/defineconfig/#parameters"])
    expect(screen.getAllByRole("group")).toHaveLength(2)
    expect(screen.getByRole("status").textContent).toBe("3 of 13 results")
    expect(screen.getByRole("option", { name: "Show more results" })).toBeTruthy()
    expect(
      [...view.container.querySelectorAll("mark")].map((mark) => mark.textContent)
    ).toStrictEqual(["Parameters", "Parameter"])
    expect(apiGroup.textContent).toContain("Parameter names and defaults.")
    expect(apiGroup.textContent).not.toContain("word ".repeat(40))
  })
})
