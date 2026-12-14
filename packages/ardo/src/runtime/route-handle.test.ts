import { describe, expect, it } from "vitest"

import type { ArdoRootModule, ArdoRouteHandle, ArdoRouteModule } from "./index"
import { readRouteHandle, routeHandleDiagnostics } from "./route-handle"

function checkModuleTypes() {
  const handle = { layout: "bare", chrome: false } satisfies ArdoRouteHandle
  const page = {
    default: () => null,
    handle,
    meta: () => [{ title: "Example" }],
  } satisfies ArdoRouteModule
  const root = {
    default: () => null,
    Layout: ({ children }) => children,
    meta: page.meta,
  } satisfies ArdoRootModule
  // @ts-expect-error Layout names have to match the supported values.
  const layoutTypo = { layout: "bar" } satisfies ArdoRouteHandle
  // @ts-expect-error The handle type only accepts known keys.
  const chromeTypo = { chrom: false } satisfies ArdoRouteHandle
  // @ts-expect-error Authored pages must export a default component.
  const noPage = { handle } satisfies ArdoRouteModule
  return { page, root, layoutTypo, chromeTypo, noPage }
}
void checkModuleTypes

describe("route handles", () => {
  it("reports misspelled keys and invalid values with source-facing diagnostics", () => {
    expect(routeHandleDiagnostics({ layout: "bar", chrom: false })).toStrictEqual([
      'Invalid value for route handle key "layout": "bar".',
      'Unknown route handle key "chrom". Did you mean "chrome"?',
    ])
  })

  it("preserves valid layout settings and site data while ignoring invalid built-in values", () => {
    const handle = { layout: "bar", contentWidth: "page", chrome: false, siteData: "present" }
    expect(readRouteHandle(handle)).toStrictEqual({
      contentWidth: "page",
      chrome: false,
      siteData: "present",
    })
    expect(routeHandleDiagnostics({ layout: "bare", fullWidth: false })).toStrictEqual([])
  })
})
