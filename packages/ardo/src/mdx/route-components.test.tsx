// @vitest-environment jsdom
import { renderHook } from "@testing-library/react"
import type { ReactNode } from "react"
import { expect, it } from "vitest"

import * as ui from "../ui"
import { builtInMdxNames } from "./built-in-names"
import { ArdoMDXComponentsContext } from "./components-context"
import { missingMdxReference } from "./missing-reference"
import { useArdoRouteMDXComponents, useMDXComponents } from "./provider"

const Tabs = () => null
const SiteTabs = () => null

it("gives a generated route its element overrides and only the built-ins it passes", () => {
  const { result } = renderHook(() => useArdoRouteMDXComponents({ Tabs }))

  expect(Object.keys(result.current).sort()).toStrictEqual([
    "CodeBlock",
    "Tabs",
    "a",
    "h2",
    "h3",
    "h4",
    "li",
    "table",
    "wrapper",
  ])
})

it("gives a route without built-ins only the element overrides", () => {
  const { result } = renderHook(() => useArdoRouteMDXComponents())

  expect(Object.keys(result.current)).not.toContain("Tabs")
  expect(Object.keys(result.current)).toContain("CodeBlock")
})

it("lets the site's components replace the built-ins a route passes", () => {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <ArdoMDXComponentsContext value={{ Tabs: SiteTabs }}>{children}</ArdoMDXComponentsContext>
  )
  const { result } = renderHook(() => useArdoRouteMDXComponents({ Tabs }), { wrapper })

  expect(result.current.Tabs).toBe(SiteTabs)
})

it("keeps every built-in in useMDXComponents, under the ardo/ui name a route imports", () => {
  const { result } = renderHook(() => useMDXComponents())

  for (const name of builtInMdxNames) {
    expect(result.current[name], name).toBe(ui[`Ardo${name}` as keyof typeof ui])
  }
  expect(result.current.img).toBe(ui.ArdoImage)
})

it("suggests a built-in the route didn't load", () => {
  expect(missingMdxReference("Acordion", true, {}).message).toContain('Did you mean "Accordion"?')
})
