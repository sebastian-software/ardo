// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { ArdoProvider } from "../runtime/hooks"
import { resolveNotFoundLocation } from "../runtime/not-found"
import { ArdoPageProvider } from "../runtime/page"
import { ArdoRoutePathsContext } from "../runtime/route-paths"
import { ArdoLocaleSwitcher, ArdoVersionSwitcher } from "./site-controls"

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function stubLocation() {
  const assign = vi.fn()
  vi.stubGlobal("location", { assign, search: "?q=typed%20links", hash: "#details" })
  return assign
}

function renderLocaleSwitcher(base = "/project/", path = "/en/guide/release-6.0") {
  render(
    <ArdoRoutePathsContext
      value={new Set(["/en/guide/release-6.0", "/de/guide/release-6.0", "/fr/guide/release-6.0"])}
    >
      <ArdoPageProvider base={base} path={path}>
        <ArdoProvider
          sidebar={[]}
          config={{
            title: "Docs",
            i18n: {
              defaultLocale: "en",
              locales: [{ id: "en" }, { id: "de" }, { id: "fr" }],
            },
          }}
        >
          <ArdoLocaleSwitcher />
        </ArdoProvider>
      </ArdoPageProvider>
    </ArdoRoutePathsContext>
  )
  return screen.getByRole<HTMLSelectElement>("combobox")
}

function renderVersionSwitcher() {
  render(
    <ArdoPageProvider base="/v3/" path="/guide/setup">
      <ArdoProvider
        sidebar={[]}
        config={{
          title: "Docs",
          versioning: {
            current: "v3",
            versions: [
              { id: "v3", label: "3.x", path: "/v3/" },
              { id: "v2", label: "2.x", path: "/v2/" },
              { id: "v1", label: "1.x", path: "/v1/" },
            ],
          },
        }}
      >
        <ArdoVersionSwitcher />
      </ArdoProvider>
    </ArdoPageProvider>
  )
  return screen.getByRole<HTMLSelectElement>("combobox", { name: "Version" })
}

/** A closed select changes its value while it handles an arrow key. */
function pressArrow(select: HTMLSelectElement, value: string) {
  fireEvent.keyDown(select, { key: "ArrowDown" })
  fireEvent.change(select, { target: { value } })
}

describe("locale navigation", () => {
  it.each(["/project/", "/project/v6/"])("preserves base %s, query and hash", (base) => {
    const assign = stubLocation()
    fireEvent.change(renderLocaleSwitcher(base), { target: { value: "de" } })
    expect(assign).toHaveBeenCalledExactlyOnceWith(
      `${base}de/guide/release-6.0/?q=typed%20links#details`
    )
  })

  it("moves through languages with arrow keys and navigates on Enter", () => {
    const assign = stubLocation()
    const select = renderLocaleSwitcher()

    pressArrow(select, "de")
    pressArrow(select, "fr")
    expect(assign).not.toHaveBeenCalled()
    expect(select.value).toBe("fr")

    fireEvent.keyDown(select, { key: "Enter" })
    expect(assign).toHaveBeenCalledExactlyOnceWith(
      "/project/fr/guide/release-6.0/?q=typed%20links#details"
    )
  })

  it("navigates right away when the reader picks from the open list", async () => {
    const assign = stubLocation()
    const select = renderLocaleSwitcher()

    // Space opens the list; the pick comes later, in its own task.
    fireEvent.keyDown(select, { key: " " })
    await new Promise((resolve) => {
      setTimeout(resolve, 0)
    })
    fireEvent.change(select, { target: { value: "de" } })

    expect(assign).toHaveBeenCalledExactlyOnceWith(
      "/project/de/guide/release-6.0/?q=typed%20links#details"
    )
  })
})

describe("locale navigation from a crafted address", () => {
  const origin = "https://docs.test"

  it.each([
    ["/", "//evil.example/en/phish"],
    ["/project/", "//evil.example/en/phish"],
    ["/", "/\\evil.example/en/phish"],
  ])("keeps base %s and page path %s on the site", (base, path) => {
    const assign = stubLocation()
    fireEvent.change(renderLocaleSwitcher(base, path), { target: { value: "de" } })
    const [href] = assign.mock.calls[0] as [string]
    expect(href).toMatch(/^\/[^/\\]/u)
    expect(new URL(href, origin).origin).toBe(origin)
  })

  it("keeps the 404 page of /project//evil.example/en/phish on the site", () => {
    const assign = stubLocation()
    const { base, path } = resolveNotFoundLocation("/project//evil.example/en/phish", {
      base: "/project/",
      deploymentBase: "/project/",
      lang: "en",
      i18n: { defaultLocale: "en", locales: [{ id: "en" }, { id: "de" }, { id: "fr" }] },
      versioning: false,
    })
    fireEvent.change(renderLocaleSwitcher(base, path), { target: { value: "de" } })
    expect(assign).toHaveBeenCalledExactlyOnceWith(
      "/project/evil.example/de/phish/?q=typed%20links#details"
    )
  })
})

describe("version navigation", () => {
  it("navigates after arrow keys only when the reader leaves the field", () => {
    const assign = stubLocation()
    const select = renderVersionSwitcher()

    pressArrow(select, "v2")
    pressArrow(select, "v1")
    expect(assign).not.toHaveBeenCalled()

    fireEvent.blur(select)
    expect(assign).toHaveBeenCalledExactlyOnceWith("/v1/")
  })

  it("restores the current version on Escape", () => {
    const assign = stubLocation()
    const select = renderVersionSwitcher()

    pressArrow(select, "v2")
    fireEvent.keyDown(select, { key: "Escape" })
    expect(select.value).toBe("v3")

    fireEvent.blur(select)
    fireEvent.keyDown(select, { key: "Enter" })
    expect(assign).not.toHaveBeenCalled()
  })

  it("navigates on a pointer selection", () => {
    const assign = stubLocation()
    fireEvent.change(renderVersionSwitcher(), { target: { value: "v2" } })
    expect(assign).toHaveBeenCalledExactlyOnceWith("/v2/")
  })
})
