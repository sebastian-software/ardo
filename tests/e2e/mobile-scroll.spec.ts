import { expect, test } from "@playwright/test"

const guide = "/v7/en/guide/getting-started/"
const api = "/v7/en/api-reference/types/ardoconfig/"
const news = "/de/news/ardo-6/"

test.use({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" })

for (const [section, path] of [
  ["guide", guide],
  ["API reference", api],
  ["news article", news],
]) {
  test(`the ${section} scrolls the document on phones`, async ({ page }) => {
    await page.goto(path)
    const header = page.locator(".ardo-header")
    // Docs pages scroll main inside the shell's scroller on wide frames; bare pages have none.
    const main = page.locator(".ardo-main-scroll, #ardo_main").first()
    await expect(main).toHaveCSS("overflow-y", "visible")
    await expect(header).toHaveCSS("position", "sticky")

    await page.evaluate(() => window.scrollTo(0, 400))

    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(200)
    expect(await main.evaluate((element) => element.scrollTop)).toBe(0)
    expect((await header.boundingBox())!.y).toBe(0)
  })
}

test("the sticky outline names the section and jumps below the trigger", async ({ page }) => {
  await page.goto(guide)
  const outline = page.locator(".ardo-page-outline")
  const trigger = outline.locator("summary")
  await expect(trigger).toHaveText("On this page")
  const initialHeight = (await trigger.boundingBox())!.height

  await page.locator("#development").evaluate((element) => {
    window.scrollBy(0, element.getBoundingClientRect().top - 110)
  })

  await expect(trigger).toHaveText("Development")
  await expect(trigger).toBeInViewport({ ratio: 1 })
  const header = (await page.locator(".ardo-header").boundingBox())!
  const stickyTrigger = (await trigger.boundingBox())!
  expect((await outline.boundingBox())!.y).toBeCloseTo(header.y + header.height, 0)
  expect(stickyTrigger.height).toBe(initialHeight)

  await trigger.click()
  await outline.getByRole("link", { name: "Production Build", exact: true }).click()
  await expect(outline).not.toHaveAttribute("open")
  await expect(trigger).toHaveText("Production Build")
  const heading = page.locator("#production-build")
  await expect(heading).toBeFocused()
  expect((await heading.boundingBox())!.y).toBeGreaterThan(stickyTrigger.y + stickyTrigger.height)
})

test("the sticky outline reflects a directly linked section", async ({ page }) => {
  await page.goto(`${guide}#development`)
  const outline = page.locator(".ardo-page-outline")
  await expect(outline.locator("summary")).toHaveText("Development")
  const bar = (await outline.boundingBox())!
  const heading = (await page.locator("#development").boundingBox())!
  expect(heading.y).toBeGreaterThan(bar.y + bar.height)
})

test("the wider Ctrl shortcut fits inside a narrow sticky header", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "platform", { value: "Linux x86_64" })
  })
  await page.goto("/en/")
  await expect(page.locator(".ardo-header kbd").filter({ hasText: "Ctrl" }).first()).toBeAttached()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
})
