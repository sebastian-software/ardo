import type { Page } from "@playwright/test"

import { AxeBuilder } from "@axe-core/playwright"
import { expect, test } from "@playwright/test"

const gettingStarted = "/v6/en/guide/getting-started/"

/** Fails on serious or critical axe violations and lists each offending rule with its nodes. */
async function expectNoSeriousViolations(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page }).analyze()
  const blocking = violations
    .filter((violation) => violation.impact === "serious" || violation.impact === "critical")
    .map((violation) => ({
      rule: violation.id,
      impact: violation.impact,
      help: violation.help,
      nodes: violation.nodes.map((node) => node.target.join(" ")),
    }))
  expect(blocking).toStrictEqual([])
}

test.describe("desktop pages", () => {
  test.skip(({ isMobile }) => isMobile, "Desktop page types run in Chromium.")

  for (const [name, path] of [
    ["home page", "/en/"],
    ["guide page", gettingStarted],
    ["component gallery", "/v6/en/guide/components/"],
  ] as const) {
    test(`the ${name} has no serious accessibility violations`, async ({ page }) => {
      await page.goto(path)
      await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible()
      await expectNoSeriousViolations(page)
    })
  }

  test("inline search results have no serious accessibility violations", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(gettingStarted)
    await page.getByRole("combobox", { name: "Search", exact: true }).fill("markdown")
    await expect(
      page.getByRole("listbox", { name: "Search results" }).getByRole("option").first()
    ).toBeVisible()
    await expectNoSeriousViolations(page)
  })

  test("the open search dialog has no serious accessibility violations", async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 })
    await page.goto(gettingStarted)
    await page.getByRole("button", { name: "Search", exact: true }).click()
    const search = page.getByRole("dialog", { name: "Search", exact: true })
    await search.getByRole("combobox", { name: "Search", exact: true }).fill("markdown")
    await expect(search.getByRole("option").first()).toBeVisible()
    await expectNoSeriousViolations(page)
  })
})

test.describe("mobile navigation", () => {
  test.skip(({ isMobile }) => !isMobile, "The drawer is checked on mobile WebKit.")

  test("the open mobile drawer has no serious accessibility violations", async ({ page }) => {
    await page.goto(gettingStarted)
    await page.getByRole("button", { name: "Toggle menu", exact: true }).click()
    await expect(
      page.getByRole("dialog", { name: "Ardo navigation menu", exact: true })
    ).toBeVisible()
    await expectNoSeriousViolations(page)
  })
})
