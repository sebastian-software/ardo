import { AxeBuilder } from "@axe-core/playwright"
import { expect, type Page, test } from "@playwright/test"

import { expectNoSeriousViolations } from "./axe"

const gettingStarted = "/v7/en/guide/getting-started/"
const markdownGuide = "/v7/en/guide/markdown/"

const landmarkRules = [
  "landmark-banner-is-top-level",
  "landmark-contentinfo-is-top-level",
  "landmark-main-is-top-level",
  "landmark-no-duplicate-banner",
  "landmark-no-duplicate-contentinfo",
  "landmark-no-duplicate-main",
  "landmark-one-main",
]

/** Landmark rules are best practices of moderate impact, so the serious-only check misses them. */
async function expectTopLevelLandmarks(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withRules(landmarkRules).analyze()
  expect(
    violations.map(({ id, nodes }) => ({ id, nodes: nodes.map((node) => node.target) }))
  ).toStrictEqual([])
  await expect(page.getByRole("contentinfo")).toHaveCount(1)
  await expect(page.locator("main footer")).toHaveCount(0)
}

/** Ids such as the skip-link target must stay unique next to generated heading ids. */
async function expectUniqueIds(page: Page) {
  const duplicates = await page.evaluate(() => {
    const seen = new Map<string, number>()
    for (const { id } of document.querySelectorAll("[id]")) seen.set(id, (seen.get(id) ?? 0) + 1)
    return [...seen].filter(([, count]) => count > 1).map(([id]) => id)
  })
  expect(duplicates).toStrictEqual([])
}

test.describe("desktop pages", () => {
  test.use({ colorScheme: "light" })
  test.skip(({ isMobile }) => isMobile, "Desktop page types run in Chromium.")

  for (const [name, path, heading] of [
    ["home page", "/en/", undefined],
    ["guide page", gettingStarted, "Getting Started"],
    ["component gallery", "/v7/en/guide/components/", /Components/u],
    ["API reference", "/v7/en/api-reference/functions/useardopage/", /useArdoPage/u],
    ["news article", "/en/news/ardo-6-1/", /Ardo 6\.1/u],
    ["404 page", "/404.html", "This page wandered off"],
  ] as const) {
    test(`the ${name} has no serious accessibility violations`, async ({ page }) => {
      await page.goto(path)
      await expect(page.getByRole("heading", { level: 1, name: heading }).first()).toBeVisible()
      await expectNoSeriousViolations(page)
    })
  }

  for (const colorScheme of ["light", "dark"] as const) {
    test(`the Markdown guide has named task checkboxes and no serious violations in ${colorScheme} mode`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme })
      await page.goto(markdownGuide)
      await expect(page.locator("html")).toHaveClass(new RegExp(`\\b${colorScheme}\\b`, "u"))
      const checkedTask = page.getByRole("checkbox", { name: "Write documentation", exact: true })
      const uncheckedTask = page.getByRole("checkbox", {
        name: "Deploy to production",
        exact: true,
      })
      await expect(checkedTask).toBeChecked()
      await expect(checkedTask).toBeDisabled()
      await expect(uncheckedTask).not.toBeChecked()
      await expect(uncheckedTask).toBeDisabled()
      await expectNoSeriousViolations(page)
    })
  }

  for (const path of [
    "/en/",
    gettingStarted,
    "/de/",
    "/v7/en/api-reference/functions/useardopage/",
  ]) {
    test(`${path} keeps its landmarks top-level and its ids unique`, async ({ page }) => {
      await page.goto(path)
      await expectTopLevelLandmarks(page)
      await expectUniqueIds(page)
    })
  }

  test("the skip link moves focus to main", async ({ page }) => {
    await page.goto(gettingStarted)
    await page.keyboard.press("Tab")
    const skipLink = page.getByRole("link", { name: "Skip to content", exact: true })
    await expect(skipLink).toBeFocused()
    await page.keyboard.press("Enter")
    await expect(page.getByRole("main")).toBeFocused()
  })

  test("a long sidebar shows the active link before any script loads", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    // Without Ardo's bundles the page never hydrates, so only the inline script can scroll.
    await page.route("**/assets/**/*.js", (route) => route.abort())
    await page.goto("/v7/en/api-reference/types/ardotocitem/")
    const nav = page.locator(".ardo-sidebar-nav")
    const active = nav.locator('a[aria-current="page"]')
    expect(await nav.evaluate((element) => element.scrollTop)).toBeGreaterThan(0)
    await expect(active).toBeInViewport()
    const [navBox, linkBox] = await Promise.all([nav.boundingBox(), active.boundingBox()])
    expect(linkBox!.y).toBeGreaterThanOrEqual(navBox!.y)
    expect(linkBox!.y + linkBox!.height).toBeLessThanOrEqual(navBox!.y + navBox!.height)
  })

  test("the guide has distinct landmarks and keeps rail labels out of the heading list", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(gettingStarted)
    await expect(page.getByRole("navigation", { name: "Docs navigation" })).toBeVisible()
    await expect(
      page.getByRole("navigation", { name: "Table of contents", exact: true })
    ).toBeVisible()
    await expect(page.getByRole("heading", { name: /^(?:Page|On this page)$/u })).toHaveCount(0)
    const { violations } = await new AxeBuilder({ page }).withRules(["landmark-unique"]).analyze()
    expect(violations).toStrictEqual([])
  })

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

  for (const colorScheme of ["light", "dark"] as const) {
    for (const path of ["/en/", gettingStarted]) {
      test(`${path} has tappable footer links and top-level landmarks in ${colorScheme} mode`, async ({
        page,
      }) => {
        await page.emulateMedia({ colorScheme })
        await page.goto(path)
        const { violations } = await new AxeBuilder({ page }).withRules(["target-size"]).analyze()
        expect(violations.flatMap(({ nodes }) => nodes.map((node) => node.target))).toStrictEqual(
          []
        )
        // The primary line's links stand alone; links inside the message sentences are inline.
        const primaryLine = page.getByRole("contentinfo").locator("p").first()
        for (const link of await primaryLine.getByRole("link").all()) {
          expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(24)
        }
        await expectTopLevelLandmarks(page)
      })
    }
  }

  test("the open mobile drawer has no serious accessibility violations", async ({ page }) => {
    await page.goto(gettingStarted)
    await page.getByRole("button", { name: "Toggle menu", exact: true }).click()
    await expect(
      page.getByRole("dialog", { name: "Ardo navigation menu", exact: true })
    ).toBeVisible()
    await expectNoSeriousViolations(page)
  })

  for (const [triggerName, dialogName] of [
    ["Toggle menu", "Ardo navigation menu"],
    ["Search", "Search"],
  ] as const) {
    test(`${dialogName} contains keyboard focus and makes the page inert`, async ({ page }) => {
      await page.goto(gettingStarted)
      const trigger = page.locator(`header button[aria-label="${triggerName}"]`).last()
      await trigger.tap()
      const dialog = page.getByRole("dialog", { name: dialogName, exact: true })
      await expect(dialog).toBeVisible()
      expect(await dialog.evaluate((element) => element.matches(":modal"))).toBe(true)
      expect(
        await trigger.evaluate((element: HTMLButtonElement) => {
          element.focus()
          return document.activeElement === element
        })
      ).toBe(false)

      for (const key of ["Tab", "Shift+Tab"]) {
        for (let press = 0; press < 30; press++) {
          await page.keyboard.press(key)
          await expect(dialog.locator(":focus")).toHaveCount(1)
        }
      }

      await page.keyboard.press("Escape")
      await expect(dialog).toHaveCount(0)
      await expect(trigger).toBeFocused()
    })
  }

  test("tapping the drawer backdrop closes it and restores the trigger", async ({ page }) => {
    await page.goto("/en/")
    const trigger = page.getByRole("button", { name: "Toggle menu", exact: true })
    await trigger.tap()
    const drawer = page.getByRole("dialog", { name: "Ardo navigation menu", exact: true })
    await expect(drawer).toBeVisible()
    const bounds = await drawer.boundingBox()
    expect(bounds?.height).toBe(page.viewportSize()?.height)
    await page.touchscreen.tap(page.viewportSize()!.width - 1, page.viewportSize()!.height / 2)
    await expect(drawer).toHaveCount(0)
    await expect(trigger).toBeFocused()
  })
})
