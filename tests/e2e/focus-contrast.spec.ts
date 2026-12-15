import { expect, test, type Page } from "@playwright/test"

const guideStops = {
  "Copy page": ".ardo-page-actions button",
  "View as Markdown": ".ardo-page-actions a",
  "code block": "article pre.shiki[tabindex]",
  "scrollable table": 'article [tabindex="0"]:has(> table)',
}

const componentStops = {
  "banner link": "#gallery-banner a",
  tab: "#gallery-tabs [role=tab]",
  "linked card": "article div[data-cols] h3 > a",
}

async function checkTabStopContrast(page: Page, stops: Record<string, string>) {
  const remaining = new Map(Object.entries(stops))
  for (let press = 0; press < 180 && remaining.size > 0; press++) {
    await page.keyboard.press("Tab")
    const measurement = await page.evaluate(
      (targets) => {
        const focused = document.activeElement
        const target = targets.find(([, selector]) => focused?.matches(selector))
        if (focused == null || target == null || !focused.matches(":focus-visible")) return null
        const [name] = target
        const indicator = name === "linked card" ? focused.closest("div[data-cols] > div") : focused
        if (indicator == null) throw new Error("Missing focus indicator")

        const style = getComputedStyle(indicator)
        const canvas = document.createElement("canvas")
        canvas.width = canvas.height = 1
        const ctx = canvas.getContext("2d", { willReadFrequently: true })
        if (ctx == null) throw new Error("Could not measure focus color")
        ctx.fillStyle = style.outlineColor
        ctx.fillRect(0, 0, 1, 1)
        const alpha = ctx.getImageData(0, 0, 1, 1).data[3]

        // Paint the surfaces beneath an inset ring, or outside the element for an outward ring.
        const surface =
          Number.parseFloat(style.outlineOffset) < 0 ? indicator : indicator.parentElement
        const backgrounds: string[] = []
        for (let layer = surface; layer != null; layer = layer.parentElement) {
          backgrounds.unshift(getComputedStyle(layer).backgroundColor)
        }
        for (const color of ["white", ...backgrounds]) {
          ctx.fillStyle = color
          ctx.fillRect(0, 0, 1, 1)
        }

        const luminance = () => {
          const [r, g, b] = [...ctx.getImageData(0, 0, 1, 1).data].map((value) => {
            const channel = value / 255
            return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
          })
          return 0.2126 * r + 0.7152 * g + 0.0722 * b
        }

        const background = luminance()
        ctx.fillStyle = style.outlineColor
        ctx.fillRect(0, 0, 1, 1)
        const ring = luminance()
        return {
          name,
          alpha,
          style: style.outlineStyle,
          width: Number.parseFloat(style.outlineWidth),
          offset: Number.parseFloat(style.outlineOffset),
          ratio: (Math.max(background, ring) + 0.05) / (Math.min(background, ring) + 0.05),
        }
      },
      [...remaining]
    )
    if (measurement == null) continue
    const label = measurement.name
    expect(measurement.style, label).toBe("solid")
    expect(measurement.width, label).toBeGreaterThanOrEqual(2)
    expect(measurement.alpha, label).toBe(255)
    expect(measurement.ratio, label).toBeGreaterThanOrEqual(3)
    if (label === "code block") expect(measurement.offset, label).toBeLessThan(0)
    remaining.delete(label)
  }
  expect([...remaining.keys()], "Focus targets reached with Tab").toEqual([])
}

for (const colorScheme of ["light", "dark"] as const) {
  test(`guide controls have opaque, high-contrast keyboard focus in ${colorScheme} mode`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme })
    await page.goto("/v7/en/guide/getting-started/")
    await expect(page.locator("html")).toHaveClass(new RegExp(`\\b${colorScheme}\\b`, "u"))
    await checkTabStopContrast(page, guideStops)

    await page.goto("/v7/en/guide/components/")
    await checkTabStopContrast(page, componentStops)
  })
}
