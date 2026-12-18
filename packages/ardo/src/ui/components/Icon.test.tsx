import { renderToStaticMarkup } from "react-dom/server"
import { expect, it } from "vitest"

import { ArdoIcon, getRegisteredIconNames, registerIcons } from "./Icon"

it("renders built-in icons and lets a site add or replace names", () => {
  expect(renderToStaticMarkup(<ArdoIcon name="Rocket" />)).toContain("<svg")
  expect(getRegisteredIconNames()).toContain("Rocket")

  registerIcons({ Rocket: () => <i data-icon="site-rocket" />, Owl: () => <i data-icon="owl" /> })

  expect(renderToStaticMarkup(<ArdoIcon name="Rocket" />)).toBe('<i data-icon="site-rocket"></i>')
  expect(renderToStaticMarkup(<ArdoIcon name="Owl" />)).toBe('<i data-icon="owl"></i>')
  const names = getRegisteredIconNames()
  expect(names.filter((name) => name === "Rocket")).toHaveLength(1)
  expect(names.at(-1)).toBe("Owl")
  expect(names).not.toContain("toString")
})
