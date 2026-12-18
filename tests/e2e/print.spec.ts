import { expect, test } from "@playwright/test"

const longPage = "/v7/en/guide/components/"

test("printing a docs page paginates the whole article without site chrome", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(longPage)
  await expect(page.getByRole("heading", { level: 1, name: "Components" })).toBeVisible()

  await page.emulateMedia({ media: "print" })
  await expect(page.locator(".ardo-header")).toBeHidden()
  await expect(page.locator(".ardo-sidebar")).toBeHidden()
  await expect(page.locator(".ardo-page-rail")).toBeHidden()
  await expect(page.locator(".ardo-copy-button").first()).toBeHidden()
  await expect(page.getByRole("heading", { level: 1, name: "Components" })).toBeVisible()
  const main = page.locator(".ardo-main-scroll")
  expect(await main.evaluate((element) => element.scrollHeight - element.clientHeight)).toBe(0)

  // Print engines paginate the document, so an inner scroller would print one screen.
  const pdf = await page.pdf({ format: "A4" })
  const pageCount = pdf.toString("latin1").match(/\/Type\s*\/Page\b/g)?.length ?? 0
  expect(pageCount).toBeGreaterThan(5)
})
