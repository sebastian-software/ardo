import { expect, test } from "@playwright/test"

test("failed inline search restores its query without opening an overlay", async ({ page }) => {
  const errors: string[] = []
  page.on("pageerror", (error) => errors.push(error.message))
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.route("**/assets/search-headings_locale_en-*.js", (route) => route.abort("failed"))
  await page.goto("/v7/en/guide/getting-started/")
  const input = page.getByRole("combobox", { name: "Search", exact: true })
  await input.fill("markdown")
  const reload = page.getByRole("button", { name: "Reload search", exact: true })
  await expect(reload).toBeVisible()
  await page.unroute("**/assets/search-headings_locale_en-*.js")
  await Promise.all([page.waitForEvent("load"), reload.click()])

  await expect(page.getByRole("dialog", { name: "Search", exact: true })).toBeHidden()
  await expect(input).toHaveValue("markdown")
  await expect(input).toBeFocused()
  await expect(
    page.getByRole("listbox", { name: "Search results" }).getByRole("option").first()
  ).toBeVisible()
  expect(errors).toEqual([])
})

test("failed search recovers by reloading once and keeps short-viewport results visible", async ({
  page,
}) => {
  const errors: string[] = []
  page.on("pageerror", (error) => errors.push(error.message))
  await page.setViewportSize({ width: 844, height: 390 })
  await page.route("**/assets/search-headings_locale_en-*.js", (route) => route.abort("failed"))
  await page.goto("/v7/en/guide/getting-started/")
  await page.getByRole("button", { name: "Search", exact: true }).click()
  const dialog = page.getByRole("dialog", { name: "Search", exact: true })
  const input = dialog.getByRole("combobox", { name: "Search", exact: true })
  await input.fill("markdown")

  const reload = dialog.getByRole("button", { name: "Reload search", exact: true })
  await expect(reload).toBeVisible()
  await expect(input).toHaveValue("markdown")
  await page.unroute("**/assets/search-headings_locale_en-*.js")
  await Promise.all([page.waitForEvent("load"), reload.click()])

  await expect(dialog).toBeVisible()
  await expect(input).toHaveValue("markdown")
  await expect(input).toBeFocused()
  await expect(dialog.getByRole("option").first()).toBeVisible()
  for (let step = 0; step < 4; step++) await input.press("ArrowDown")
  const selected = dialog.getByRole("option", { selected: true })
  await expect(selected).toBeInViewport({ ratio: 1 })
  await expect(dialog.getByText("to close", { exact: false })).toBeInViewport({ ratio: 1 })

  await page.reload()
  await expect(dialog).toBeHidden()
  expect(errors).toEqual([])
})

test("failed text shards keep heading results with a working retry", async ({ page }) => {
  const errors: string[] = []
  page.on("pageerror", (error) => errors.push(error.message))
  await page.setViewportSize({ width: 1440, height: 900 })
  const shards = "**/assets/search-text_locale_en_shard_*.js"
  await page.route(shards, (route) => route.abort("failed"))
  await page.goto("/v7/en/guide/getting-started/")
  const input = page.getByRole("combobox", { name: "Search", exact: true })
  await input.fill("markdown")

  const retry = page.getByRole("button", { name: "Try again", exact: true })
  await expect(retry).toBeVisible()
  await expect(page.getByText("Some results couldn't load.", { exact: true })).toBeVisible()
  const results = page.getByRole("listbox", { name: "Search results" }).getByRole("option")
  await expect(results.first()).toBeVisible()

  await page.unroute(shards)
  await retry.click()
  await expect(retry).toBeHidden()
  await expect(results.first()).toBeVisible()
  await expect(input).toHaveValue("markdown")
  expect(errors).toEqual([])
})
