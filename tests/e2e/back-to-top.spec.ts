import { expect, type Page, test } from "@playwright/test"

const guide = "/v7/en/guide/configuration/"

function backToTop(page: Page) {
  return page.getByRole("button", { name: "Back to top" })
}

function overlaps(a: { x: number; y: number; width: number; height: number }, b: typeof a) {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
}

test.describe("desktop", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test("returns the scrolling shell to the top and focuses the content", async ({ page }) => {
    await page.goto(guide)
    const scroller = page.locator(".ardo-main-scroll")
    await expect(backToTop(page)).toBeHidden()

    await scroller.evaluate((element) => {
      element.scrollTop = element.clientHeight * 2
    })
    await expect(backToTop(page)).toBeVisible()

    await backToTop(page).click()

    await expect.poll(() => scroller.evaluate((element) => element.scrollTop)).toBe(0)
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
    await expect(page.locator("#ardo_main")).toBeFocused()
    await expect(backToTop(page)).toBeHidden()
  })

  test("keeps clear of the sticky, overflowing page rail", async ({ page }) => {
    await page.goto(guide)
    const scroller = page.locator(".ardo-main-scroll")
    const rail = page.locator(".ardo-page-rail")
    // Midway through the article the rail is stuck and its outline is taller than it, so only the
    // clearance keeps its bottom edge above the button. At the end, the footer pushes it up anyway.
    const scrollTo = (fraction: number) =>
      scroller.evaluate((element, at) => {
        element.scrollTop = (element.scrollHeight - element.clientHeight) * at
      }, fraction)
    await scrollTo(0.45)
    const stuckTop = (await rail.boundingBox())!.y
    await scrollTo(0.5)
    await expect(backToTop(page)).toBeVisible()

    expect((await rail.boundingBox())!.y).toBe(stuckTop)
    expect(await rail.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true)
    const button = (await backToTop(page).boundingBox())!
    expect(overlaps(button, (await rail.boundingBox())!)).toBe(false)
  })

  test("works from the keyboard at the end of the page", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" })
    await page.goto(guide)
    const scroller = page.locator(".ardo-main-scroll")
    // The end of the page, where the footer follows main in the same scroller.
    await scroller.evaluate((element) => {
      element.scrollTop = element.scrollHeight
    })
    await expect(backToTop(page)).toBeVisible()

    await backToTop(page).focus()
    await page.keyboard.press("Enter")

    // Reduced motion jumps at once instead of animating.
    expect(await scroller.evaluate((element) => element.scrollTop)).toBe(0)
    await expect(page.locator("#ardo_main")).toBeFocused()
  })
})

test.describe("phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" })

  test("returns the document to the top", async ({ page }) => {
    await page.goto(guide)
    await expect(backToTop(page)).toBeHidden()

    await page.evaluate(() => window.scrollTo(0, window.innerHeight * 2))
    await expect(backToTop(page)).toBeVisible()
    const button = (await backToTop(page).boundingBox())!
    expect(button.x + button.width).toBeLessThanOrEqual(390)
    expect(button.y + button.height).toBeLessThanOrEqual(844)

    await backToTop(page).click()

    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
    await expect(page.locator("#ardo_main")).toBeFocused()
  })

  test("stays behind the open mobile navigation", async ({ page }) => {
    await page.goto(guide)
    await page.evaluate(() => window.scrollTo(0, window.innerHeight * 2))
    await expect(backToTop(page)).toBeVisible()
    const button = (await backToTop(page).boundingBox())!

    await page.getByRole("button", { name: "Toggle menu" }).click()
    await expect(page.getByRole("dialog")).toBeVisible()

    // The modal drawer and its backdrop sit in the top layer, above the button.
    const topmost = await page.evaluate(
      ({ x, y }) => document.elementFromPoint(x, y)?.closest(".ardo-back-to-top") != null,
      { x: button.x + button.width / 2, y: button.y + button.height / 2 }
    )
    expect(topmost).toBe(false)
  })
})
