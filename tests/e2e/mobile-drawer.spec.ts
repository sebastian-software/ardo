import { expect, test } from "@playwright/test"

test.use({ hasTouch: true, isMobile: true })

const gettingStarted = "/v7/en/guide/getting-started/"

for (const viewport of [
  { width: 375, height: 812 },
  { width: 390, height: 844 },
]) {
  test(`mobile search and settings fields use at least 16px at ${viewport.width}px`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport)
    await page.goto(gettingStarted)
    await page.getByRole("button", { name: "Toggle menu", exact: true }).tap()
    const drawer = page.getByRole("dialog", { name: "Ardo navigation menu", exact: true })
    await expect(drawer.locator("select")).toHaveCount(2)
    for (const select of await drawer.locator("select").all()) {
      expect(
        await select.evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize))
      ).toBeGreaterThanOrEqual(16)
    }

    await page.keyboard.press("Escape")
    await page.getByRole("button", { name: "Search", exact: true }).tap()
    const input = page.getByRole("dialog", { name: "Search", exact: true }).locator("input")
    await expect(input).toBeFocused()
    expect(
      await input.evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize))
    ).toBeGreaterThanOrEqual(16)
  })
}

test("mobile drawer avoids repeating sections and leaves room for touch controls", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(gettingStarted)
  expect(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(true)
  const actions = page.locator(".ardo-page-actions").locator("a, button")
  await expect(actions).toHaveCount(2)
  const edit = page.getByRole("link", { name: "Edit this page on GitHub", exact: true })
  for (const action of [...(await actions.all()), edit]) {
    const box = await action.boundingBox()
    expect(box?.height).toBeGreaterThanOrEqual(40)
  }

  await page.getByRole("button", { name: "Toggle menu", exact: true }).tap()
  const drawer = page.getByRole("dialog", { name: "Ardo navigation menu", exact: true })
  const sections = drawer.locator(".ardo-sidebar-tabs")
  for (const name of ["Guide", "API reference"]) {
    await expect(drawer.getByRole("link", { name, exact: true })).toHaveCount(1)
    await expect(sections.getByRole("link", { name, exact: true })).toBeVisible()
  }
  await expect(drawer.getByRole("link", { name: "News", exact: true })).toBeVisible()

  const sidebar = drawer.locator(".ardo-sidebar-nav")
  const firstLink = sidebar.getByRole("link").first()
  await expect(firstLink).toBeInViewport({ ratio: 1 })
  const firstLinkBox = await firstLink.boundingBox()
  expect(firstLinkBox?.y).toBeLessThan(250)
  expect(firstLinkBox?.height).toBeGreaterThanOrEqual(40)

  const disclosure = sidebar.getByRole("button", { name: "Expand Releases", exact: true })
  const disclosureBox = await disclosure.boundingBox()
  expect(disclosureBox?.width).toBeGreaterThanOrEqual(32)
  expect(disclosureBox?.height).toBeGreaterThanOrEqual(32)
  expect(
    await drawer.locator("a[href], button, select").evaluateAll((controls) =>
      controls
        .filter((control) => control.closest("[hidden], [inert]") == null)
        .filter((control) => control.getBoundingClientRect().height < 32)
        .map((control) => control.getAttribute("aria-label") ?? control.textContent)
    )
  ).toEqual([])
})

for (const path of ["/v7/en/guide/troubleshooting/", "/v7/en/api-reference/types/ardotocitem/"]) {
  test(`mobile drawer opens at the current page on ${path}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(path)
    const trigger = page.getByRole("button", { name: "Toggle menu", exact: true })
    await trigger.tap()
    const drawer = page.getByRole("dialog", { name: "Ardo navigation menu", exact: true })
    const current = drawer.locator('.ardo-sidebar-nav a[aria-current="page"]')
    await expect(current).toHaveAttribute("href", path)
    await expect(current).toBeFocused()
    await expect(current).toBeInViewport({ ratio: 1 })
    const position = await current.evaluate((link) => {
      const panel = link.closest("dialog")!
      const { top, height } = panel.getBoundingClientRect()
      return {
        top: link.getBoundingClientRect().top - top,
        upperThird: height / 3,
        remainingScroll: panel.scrollHeight - panel.clientHeight - panel.scrollTop,
      }
    })
    // Near the end of the list the scroller can reach its limit before the upper third.
    expect(
      Math.min(position.top - position.upperThird, position.remainingScroll)
    ).toBeLessThanOrEqual(1)

    const logo = drawer.getByRole("link", { name: "Ardo", exact: true })
    await logo.focus()
    await page.keyboard.press("Shift+Tab")
    await expect(drawer.getByRole("link", { name: "github", exact: true })).toBeFocused()
    await page.keyboard.press("Tab")
    await expect(logo).toBeFocused()
    await page.keyboard.press("Escape")
    await expect(drawer).toBeHidden()
    await expect(trigger).toBeFocused()
  })
}
