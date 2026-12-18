import { expect, type Page, test } from "@playwright/test"
import { createHash } from "node:crypto"

// A deep page in a long section: the active link starts far below the sidebar's fold.
const deepPage = "/v7/en/api-reference/types/ardotocitem/"

type Frame = { top: number; inView: boolean }
type SampledWindow = typeof globalThis & { ardoSidebarFrames?: Frame[] }

function sampledFrames(page: Page) {
  return page.evaluate(() => (globalThis as SampledWindow).ardoSidebarFrames ?? [])
}

function sampledFrameCount(page: Page) {
  return page.evaluate(() => (globalThis as SampledWindow).ardoSidebarFrames?.length ?? 0)
}

function activeLinkInView(page: Page) {
  return page.locator(".ardo-sidebar-nav").evaluate((nav) => {
    const link = nav.querySelector('a[aria-current="page"]')
    if (link == null) return false
    const box = nav.getBoundingClientRect()
    const { top, bottom } = link.getBoundingClientRect()
    return nav.clientHeight > 0 && top >= box.top && bottom <= box.bottom
  })
}

async function waitForHydration(page: Page) {
  // The theme toggle gets its action label only once the page has hydrated. At compact widths
  // it sits in the closed menu, so it is attached but hidden.
  await expect(page.locator('button[aria-label^="Switch to"]').first()).toBeAttached()
}

test("the active link is in view from the first frame and never jumps", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  const cdp = await page.context().newCDPSession(page)
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 })
  // Sample every frame from the first one the sidebar takes part in, through hydration.
  await page.addInitScript(() => {
    const samples: Frame[] = []
    ;(globalThis as SampledWindow).ardoSidebarFrames = samples
    const sample = () => {
      const nav = document.querySelector(".ardo-sidebar-nav")
      if (nav != null) {
        const link = nav.querySelector('a[aria-current="page"]')
        const box = nav.getBoundingClientRect()
        const linkBox = link?.getBoundingClientRect()
        samples.push({
          top: nav.scrollTop,
          inView: linkBox != null && linkBox.top >= box.top && linkBox.bottom <= box.bottom,
        })
      }
      requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
  })

  await page.goto(deepPage)
  await waitForHydration(page)
  const hydratedAt = await sampledFrameCount(page)
  // Keep sampling for a while after hydration, when the client fallback runs.
  await expect.poll(() => sampledFrameCount(page)).toBeGreaterThan(hydratedAt + 30)

  const frames = await sampledFrames(page)
  expect(frames[0]).toStrictEqual({ top: frames[0]!.top, inView: true })
  expect(frames[0]!.top).toBeGreaterThan(0)
  expect(new Set(frames.map((frame) => frame.top))).toStrictEqual(new Set([frames[0]!.top]))
})

test("the client aligns the active link when a CSP blocks the inline script", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  // Allow every other inline script by hash, as a site with a strict policy would, but not the
  // sidebar's, so only the client fallback can bring the link into view.
  await page.route(`**${deepPage}`, async (route) => {
    const response = await route.fetch()
    const html = await response.text()
    const hashes = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gu)]
      .map(([, code]) => code!)
      .filter((code) => !code.includes(".ardo-sidebar-nav"))
      .map((code) => `'sha256-${createHash("sha256").update(code).digest("base64")}'`)
    await route.fulfill({
      response,
      body: html,
      headers: {
        ...response.headers(),
        "content-security-policy": `script-src 'self' ${hashes.join(" ")}`,
      },
    })
  })
  const blocked: string[] = []
  page.on("console", (message) => {
    if (message.text().includes("Content Security Policy")) blocked.push(message.text())
  })

  await page.goto(deepPage)
  await waitForHydration(page)

  expect(blocked).toHaveLength(1)
  await expect.poll(() => activeLinkInView(page)).toBe(true)
})

test("a sidebar that appears when the window widens shows the active link", async ({ page }) => {
  // Below 64rem the sidebar is hidden, so the pre-paint script has nothing to measure.
  await page.setViewportSize({ width: 800, height: 720 })
  await page.goto(deepPage)
  await waitForHydration(page)

  await page.setViewportSize({ width: 1280, height: 720 })

  await expect.poll(() => activeLinkInView(page)).toBe(true)
})

test("hydration keeps where the reader scrolled the sidebar before it", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  // Hold every bundle until the reader has scrolled, as on a slow connection.
  let release!: () => void
  const bundles = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route("**/assets/**/*.js", async (route) => {
    await bundles
    await route.continue()
  })

  await page.goto(deepPage, { waitUntil: "commit" })
  const nav = page.locator(".ardo-sidebar-nav[data-aligned]")
  await expect(nav).toBeAttached()
  expect(await nav.evaluate((element) => element.scrollTop)).toBeGreaterThan(100)
  await nav.evaluate((element) => {
    element.scrollTop = 100
  })
  expect(await activeLinkInView(page)).toBe(false)

  release()
  await waitForHydration(page)
  // Give the client fallback a few frames to act, as it would have before the fix.
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(resolve))
      })
  )

  expect(await nav.evaluate((element) => element.scrollTop)).toBe(100)
})
