import { gzipSync } from "node:zlib"

import { expect, type Response, test } from "@playwright/test"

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

// Chunks only documentation or 404 pages need. `not-found-context` is the small context the root
// error boundary reads, so it may load; the 404 page itself may not.
const docOnlyChunk =
  /\/(?:DocPage|generated-sidebars_|not-found-(?!context)|static-not-found-client)[^/]*\.js$/u

for (const width of [390, 430]) {
  test(`homepage at ${width}px and 3x stays on its origin and under 450 KB`, async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({
      baseURL,
      viewport: { width, height: 844 },
      deviceScaleFactor: 3,
    })
    const page = await context.newPage()
    const origin = new URL(baseURL!).origin
    const requests: string[] = []
    const transfers: Array<Promise<number>> = []
    page.on("request", (request) => requests.push(request.url()))
    page.on("response", (response) => transfers.push(transferSize(response)))
    await page.goto("/en/")
    await page.waitForLoadState("networkidle")
    const sizes = await Promise.all(transfers)
    const transferred = sizes.reduce((sum, size) => sum + size, 0)
    await context.close()

    // The build bakes in the npm facts, so a reader's browser never contacts npm.
    expect(requests.filter((url) => !url.startsWith(origin) && !url.startsWith("data:"))).toEqual(
      []
    )
    expect(requests.filter((url) => docOnlyChunk.test(url))).toEqual([])
    // Screenshots far down the page wait until the reader scrolls toward them. The code block is
    // lazy too, but close enough to the first screen that browsers fetch it right away.
    expect(
      requests.filter((url) => /\/assets\/(?:callouts|components|api-page)-/u.test(url))
    ).toEqual([])
    expect(requests.filter((url) => /\/assets\/guide-page-1600-/u.test(url))).toEqual([])
    expect(transferred).toBeLessThan(450 * 1024)
  })
}

test("the home page preloads none of the doc or 404 page chunks", async ({ page }) => {
  await page.goto("/en/")
  const preloads = await page
    .locator('link[rel="modulepreload"], script[type="module"][src]')
    .evaluateAll((elements) =>
      elements.map((element) => element.getAttribute("href") ?? element.getAttribute("src") ?? "")
    )

  expect(preloads.length).toBeGreaterThan(0)
  expect(preloads.filter((url) => docOnlyChunk.test(url))).toEqual([])
  // Only the guide page screenshot, the largest image of a desktop's first screen, jumps the queue.
  await expect(page.locator('img[fetchpriority="high"]')).toHaveCount(1)
  await expect(page.locator('img[fetchpriority="high"]')).toHaveAttribute("srcset", /guide-page/u)
  await expect(page.locator('img[srcset*="code-block"]')).toHaveAttribute("loading", "lazy")
})

/**
 * What a response costs on GitHub Pages: the local server sends text uncompressed, so text is
 * counted gzipped, as Pages serves it.
 */
async function transferSize(response: Response): Promise<number> {
  const body = await response.body().catch(() => Buffer.alloc(0))
  const type = response.headers()["content-type"] ?? ""
  return /text|javascript|json|svg|xml/u.test(type) ? gzipSync(body).length : body.length
}
