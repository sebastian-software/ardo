import { expect, test } from "@playwright/test"

for (const width of [320, 390, 430, 760, 768, 769, 1024, 1280]) {
  const [minimumGap, maximumGap] = width <= 768 ? [88, 104] : [128, 192]
  test(`homepage sections stay separated at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.goto("/en/")
    const card = page.getByRole("heading", { name: "Serve it", exact: true }).locator("..")
    const label = page.getByText("the easy way in", { exact: true })
    const cardBounds = (await card.boundingBox())!
    const labelBounds = (await label.boundingBox())!
    const gap = labelBounds.y - (cardBounds.y + cardBounds.height)
    expect(gap).toBeGreaterThanOrEqual(minimumGap)
    expect(gap).toBeLessThanOrEqual(maximumGap)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  })
}

for (const locale of ["de", "fr", "es"]) {
  test(`localized homepage keeps section spacing in ${locale}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(`/${locale}/`)
    const spacing = await page.locator("#setup").evaluate((element) => {
      const previous = element.previousElementSibling!
      const headings = [...previous.querySelectorAll("h3")]
      const card = headings.at(-1)!.parentElement!
      const label = element.querySelector("p")!
      return label.getBoundingClientRect().top - card.getBoundingClientRect().bottom
    })
    expect(spacing).toBeGreaterThanOrEqual(88)
    expect(spacing).toBeLessThanOrEqual(104)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  })
}

test("homepage loads only its own assets and keeps images below the fold for later", async ({
  page,
  baseURL,
}) => {
  const origin = new URL(baseURL!).origin
  const requests: string[] = []
  page.on("request", (request) => requests.push(request.url()))
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/en/")
  await page.waitForLoadState("networkidle")

  // The build bakes in the npm facts, so a reader's browser never contacts npm.
  expect(requests.filter((url) => !url.startsWith(origin) && !url.startsWith("data:"))).toEqual([])
  // Doc-only code stays off the home page.
  expect(
    requests.filter((url) => /\/(?:DocPage|generated-sidebars_)[^/]*\.js$/u.test(url))
  ).toEqual([])
  expect(requests.some((url) => /\/assets\/(?:callouts|components|api-page)-/u.test(url))).toBe(
    false
  )
  await expect(page.locator('img[fetchpriority="high"]')).toHaveAttribute("srcset", /640w/u)
})
