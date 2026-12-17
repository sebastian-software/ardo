import { expect, type Page, test } from "@playwright/test"

const guide = "/v7/en/guide/getting-started/"

function mainScrollTop(page: Page) {
  return page.locator(".ardo-main-scroll").evaluate((main) => main.scrollTop)
}

test("scroll keys move the docs content right after load", async ({ page }) => {
  await page.goto(guide)
  await page.waitForLoadState("networkidle")

  await page.keyboard.press("PageDown")

  await expect.poll(() => mainScrollTop(page)).toBeGreaterThan(300)
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true)
  await page.keyboard.press("Tab")
  await expect(page.locator('a[href="#ardo_main"]')).toBeFocused()
})

test("a reload keeps the reading position", async ({ page }) => {
  await page.goto(guide)
  await page.locator(".ardo-main-scroll").evaluate((main) => {
    main.scrollTop = 1200
  })

  await page.reload()

  expect(await mainScrollTop(page)).toBe(1200)
})

test("a fragment still lands on its heading", async ({ page }) => {
  await page.goto(guide)
  await page.locator(".ardo-main-scroll").evaluate((main) => {
    main.scrollTop = 1200
  })
  await page.goto("/v7/en/guide/markdown/")
  await page.goto(`${guide}#development`)

  const heading = await page.locator("#development").boundingBox()
  expect(heading?.y).toBeGreaterThanOrEqual(0)
  expect(heading?.y).toBeLessThan(200)
})

test("the desktop rail reveals the active link as the article scrolls", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto("/v7/en/guide/configuration/")

  const rail = page.locator(".ardo-page-rail")
  await expect(rail).toBeVisible()
  expect(await rail.evaluate((element) => element.scrollHeight)).toBeGreaterThan(
    await rail.evaluate((element) => element.clientHeight)
  )

  for (const id of ["i18n", "frontmatter", "site-configuration"]) {
    const expectedScrollTop = await page.locator(`[id="${id}"]`).evaluate((heading) => {
      const main = document.querySelector<HTMLElement>(".ardo-main-scroll")!
      main.scrollTop += heading.getBoundingClientRect().top - main.getBoundingClientRect().top - 48
      return main.scrollTop
    })
    const entry = rail.locator(`a[href="#${id}"]`)
    await expect(entry).toHaveAttribute("aria-current", "location")
    await expect(entry).toBeInViewport({ ratio: 0.99 })
    expect(await mainScrollTop(page)).toBe(expectedScrollTop)
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
  }
})
