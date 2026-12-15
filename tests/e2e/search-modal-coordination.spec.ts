import { expect, test } from "@playwright/test"

test.use({ hasTouch: true })

const gettingStarted = "/v7/en/guide/getting-started/"

test("the search shortcut replaces mobile navigation and restores the search trigger", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(gettingStarted)
  await page.getByRole("button", { name: "Toggle menu", exact: true }).tap()
  const menu = page.getByRole("dialog", { name: "Ardo navigation menu", exact: true })
  await expect(menu).toBeVisible()

  await page.keyboard.press("ControlOrMeta+k")
  const search = page.getByRole("dialog", { name: "Search", exact: true })
  const input = search.getByRole("combobox", { name: "Search", exact: true })
  await expect(menu).toBeHidden()
  await expect(page.getByRole("dialog")).toHaveCount(1)
  await expect(input).toBeFocused()
  await input.fill("markdown")
  await expect(search.getByRole("option").first()).toBeVisible()

  // A real pointer action catches a search panel hidden beneath the drawer backdrop.
  await search.getByRole("button", { name: "Close search", exact: true }).tap()
  await expect(page.getByRole("dialog")).toHaveCount(0)
  await expect(page.getByRole("button", { name: "Search", exact: true })).toBeFocused()
})

test("an open search owns shortcut typing and focus return after a desktop resize", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(gettingStarted)
  await page.getByRole("button", { name: "Search", exact: true }).tap()
  const search = page.getByRole("dialog", { name: "Search", exact: true })
  const input = search.getByRole("combobox", { name: "Search", exact: true })
  await input.fill("markdown")
  await expect(search.getByRole("option").first()).toBeVisible()

  await page.setViewportSize({ width: 1440, height: 900 })
  await search.getByRole("button", { name: "Close search", exact: true }).focus()
  await page.keyboard.press("ControlOrMeta+k")
  await expect(input).toBeFocused()
  await page.keyboard.press("ControlOrMeta+a")
  await page.keyboard.type("accordion")
  await expect(input).toHaveValue("accordion")
  await expect(page.getByRole("listbox", { name: "Search results" })).toHaveCount(1)
  expect(
    await page.locator('input[role="combobox"]').evaluateAll((elements) =>
      elements.map((element) => ({
        modal: element.closest("dialog") != null,
        value: element.getAttribute("value"),
      }))
    )
  ).toContainEqual({ modal: false, value: "" })

  await expect(search.getByText("esc to close results", { exact: true })).toBeVisible()

  // Escape follows the combobox pattern before it reaches the dialog: the first press closes the
  // results, the second clears the field, and only then does Escape close the overlay.
  await page.keyboard.press("Escape")
  await expect(page.getByRole("listbox", { name: "Search results" })).toHaveCount(0)
  await expect(search).toBeVisible()
  await expect(input).toBeFocused()
  await expect(search.getByText("esc to clear the query", { exact: true })).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(input).toHaveValue("")
  await expect(search).toBeVisible()
  await expect(search.getByText("esc to close search", { exact: true })).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(search).toBeHidden()
  await expect(page.getByRole("combobox", { name: "Search", exact: true })).toBeFocused()
})

test("search groups and highlights results and exposes later matches through the keyboard", async ({
  page,
}) => {
  await page.goto(gettingStarted)
  const input = page.getByRole("combobox", { name: "Search", exact: true })
  const listbox = page.getByRole("listbox", { name: "Search results" })
  await input.fill("sidebar")

  const results = listbox.locator('a[role="option"]')
  await expect(results).toHaveCount(10)
  await expect(page.getByRole("status").filter({ hasText: /^10 of \d+ results$/u })).toHaveCount(1)
  await expect(listbox.getByRole("group", { name: /Frontmatter/u })).toBeVisible()
  await expect(
    listbox
      .locator("mark")
      .filter({ hasText: /^sidebar$/iu })
      .first()
  ).toBeVisible()
  const firstResults = await results.evaluateAll((elements) =>
    elements.map((element) => element.id)
  )

  for (let i = 0; i < 10; i++) await input.press("ArrowDown")
  const more = listbox.getByRole("option", { name: "Show more results", selected: true })
  const selectedMore = await more.getAttribute("id")
  expect(selectedMore).toBeTruthy()
  await expect(input).toHaveAttribute("aria-activedescendant", selectedMore ?? "")
  await input.press("Enter")

  await expect(results).toHaveCount(20)
  await expect(page.getByRole("status").filter({ hasText: /^20 of \d+ results$/u })).toHaveCount(1)
  const next = results.nth(10)
  await expect(next).toHaveAttribute("aria-selected", "true")
  const expandedIds = await results.evaluateAll((elements) => elements.map((element) => element.id))
  expect(expandedIds.slice(0, 10)).toEqual(firstResults)
  await expect(input).toBeFocused()

  await input.fill("verison")
  await expect(listbox.getByRole("option", { name: /version/iu }).first()).toBeVisible()
  await input.fill("admonition")
  await expect(listbox.getByRole("option", { name: /callout/iu }).first()).toBeVisible()
})
