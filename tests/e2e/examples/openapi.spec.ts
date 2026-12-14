import { expect, test } from "@playwright/test"

import { expectNoSeriousViolations } from "../axe"

test("the generated OpenAPI index and operation have no serious accessibility violations", async ({
  page,
}) => {
  await page.goto("/api/")
  await expect(page.getByRole("heading", { level: 1, name: "Pet API", exact: true })).toBeVisible()
  await expectNoSeriousViolations(page)

  await page
    .locator(".ardo-content-body")
    .getByRole("link")
    .filter({ hasText: "GET /pets" })
    .click()
  await expect(
    page.getByRole("heading", { level: 1, name: "GET /pets", exact: true })
  ).toBeVisible()
  await expectNoSeriousViolations(page)
})
