// @vitest-environment jsdom

import { act, renderHook } from "@testing-library/react"
import { expect, it } from "vitest"

import { buildSearchIndex } from "./build-search-index"
import { type SearchDoc, searchIndexOptions } from "./search-index"
import { useShownResults } from "./search-state"

/** 25 pages titled "Topic N", with `body` as each page's text. */
function topics(body: (index: number) => string): SearchDoc[] {
  return Array.from({ length: 25 }, (_unused, index) => ({
    id: String(index),
    title: `Topic ${index + 1}`,
    pageTitle: `Topic ${index + 1}`,
    content: `Topic ${index + 1} ${body(index)}`,
    excerpt: "",
    path: `/topics/${index + 1}`,
  }))
}

async function indexes() {
  const headings = await buildSearchIndex(
    topics(() => ""),
    searchIndexOptions
  )
  // The text moves the last five pages to the top.
  const text = await buildSearchIndex(
    topics((index) => (index >= 20 ? "topic topic topic" : "notes")),
    searchIndexOptions
  )
  return { headings: { index: headings, complete: false }, text: { index: text, complete: true } }
}

it("keeps a selected Show more selected and collapsed when the text refines the results", async () => {
  const { headings, text } = await indexes()
  const { result } = renderHook(() => useShownResults())

  act(() => {
    result.current.showResults(headings, "topic", 1)
  })
  // The 11th option is "Show more".
  act(() => {
    result.current.setSelectedIndex(10)
  })
  act(() => {
    result.current.showResults(text, "topic", 1)
  })

  expect(result.current.selectedIndex).toBe(10)
  expect(result.current.limit).toBe(10)
})

it("lets go of the results' index when the field is cleared", async () => {
  const { headings } = await indexes()
  const { result } = renderHook(() => useShownResults())

  act(() => {
    result.current.showResults(headings, "topic", 1)
  })
  expect(result.current.sourceRef.current.index).toBe(headings.index)
  act(() => {
    result.current.clearResults()
  })

  expect(result.current.sourceRef.current).toStrictEqual({ request: -1, matches: [] })
  expect(result.current.shown.matches).toStrictEqual([])
})
