// @vitest-environment jsdom

import { act } from "@testing-library/react"
import { hydrateRoot, type Root } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import { ArdoPageProvider } from "../../runtime/page"
import { ArdoCard } from "./Card"

let root: Root | undefined

afterEach(() => {
  act(() => root?.unmount())
  root = undefined
  document.body.innerHTML = ""
  vi.restoreAllMocks()
})

describe("linked card hydration", () => {
  it("hydrates a link in the card body without nested anchors", () => {
    const errors = vi.spyOn(console, "error").mockImplementation(vi.fn())
    const tree = (
      <ArdoPageProvider>
        <ArdoCard title="Install" href="/guide/install">
          See <a href="/faq">the FAQ</a>.
        </ArdoCard>
      </ArdoPageProvider>
    )
    const container = document.createElement("div")
    // The HTML parser closes an outer link at a nested one, so this round trip
    // shows the DOM the browser builds from the server markup.
    container.innerHTML = renderToString(tree)
    document.body.append(container)

    act(() => {
      root = hydrateRoot(container, tree)
    })

    expect(errors).not.toHaveBeenCalled()
    const links = [...container.querySelectorAll("a")]
    expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toStrictEqual([
      ["Install", "/guide/install/"],
      ["the FAQ", "/faq"],
    ])
    expect(links.some((link) => link.querySelector("a") != null)).toBe(false)
  })
})
