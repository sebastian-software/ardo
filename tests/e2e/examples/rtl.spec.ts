import { expect, test, type Page } from "@playwright/test"

const box = async (page: Page, selector: string) => {
  const rect = await page.locator(selector).first().boundingBox()
  if (rect == null) throw new Error(`${selector} is not rendered`)
  return rect
}

for (const [locale, dir] of [
  ["en", "ltr"],
  ["ar", "rtl"],
] as const) {
  test(`${locale} renders <html dir="${dir}"> and lays the chrome out ${dir}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(`/${locale}/guide/introduction/`)
    await expect(page.locator("html")).toHaveAttribute("lang", locale)
    await expect(page.locator("html")).toHaveAttribute("dir", dir)

    const sidebar = await box(page, "aside")
    const main = await box(page, "main")
    if (dir === "rtl") expect(sidebar.x).toBeGreaterThanOrEqual(main.x + main.width - 1)
    else expect(sidebar.x + sidebar.width).toBeLessThanOrEqual(main.x + 1)

    // The skip link appears at the inline-start corner when it takes focus.
    await page.keyboard.press("Tab")
    const skip = await box(page, 'a[href="#main-content"]')
    if (dir === "rtl") expect(skip.x + skip.width).toBeGreaterThan(1440 / 2)
    else expect(skip.x).toBeLessThan(1440 / 2)
  })

  test(`${locale} opens the mobile drawer from the inline-start edge`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(`/${locale}/guide/introduction/`)
    await page.getByRole("button", { name: "Toggle menu" }).click()
    const drawer = page.getByRole("dialog")
    await expect(drawer).toBeVisible()
    // Wait for the slide to settle before measuring.
    await expect(async () => {
      const panel = await box(page, ".ardo-mobile-panel")
      if (dir === "rtl") expect(Math.round(panel.x + panel.width)).toBe(390)
      else expect(Math.round(panel.x)).toBe(0)
    }).toPass({ timeout: 5_000 })
  })
}
