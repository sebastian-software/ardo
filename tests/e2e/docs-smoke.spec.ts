import { expect, test } from "@playwright/test"

const docsBasePath = "/v7/en"
const gettingStartedPath = `${docsBasePath}/guide/getting-started`

test("heading links work on hover and by keyboard without adding text to outlines or Copy page", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(`${docsBasePath}/guide/theming/`)
  await context.grantPermissions(["clipboard-read", "clipboard-write"])
  const heading = page.getByRole("heading", { name: "Callout box in MDX", level: 4, exact: true })
  const link = heading.getByRole("link", { name: "Link to section: Callout box in MDX" })
  await expect(link).toHaveAttribute("href", "#callout-box-in-mdx")
  await expect(link).toHaveCSS("opacity", "0")
  await heading.hover()
  await expect(link).toHaveCSS("opacity", "1")
  await page.getByRole("heading", { level: 1 }).hover()
  await heading.evaluate((element) => {
    element.tabIndex = -1
    element.focus()
  })
  await page.keyboard.press("Tab")
  await expect(link).toBeFocused()
  await expect(link).toHaveCSS("opacity", "1")
  await page.keyboard.press("Enter")
  await expect(page).toHaveURL(/#callout-box-in-mdx$/u)
  await expect(page.getByRole("navigation", { name: "Table of contents" })).not.toContainText(
    "Link to section:"
  )
  await page.getByRole("button", { name: "Copy page", exact: true }).click()
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toContain("#### Callout box in MDX")
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  expect(copied).not.toContain("Link to section:")
  expect(copied).not.toContain("ardo-heading-anchor")
})

test("deep API pages show the versioned breadcrumb on desktop", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(`${docsBasePath}/api-reference/types/ardotocitem/`)
  const trail = page.getByRole("navigation", { name: "Breadcrumb", exact: true })
  await expect(trail).toBeVisible()
  await expect(trail.getByRole("listitem")).toHaveText(["API reference", "Types", "ArdoTOCItem"])
  await expect(trail.locator('[aria-current="page"]')).toHaveText("ArdoTOCItem")
  const reference = trail.getByRole("link", { name: "API reference", exact: true })
  await expect(reference).toHaveAttribute("href", `${docsBasePath}/api-reference/`)
  await reference.click()
  await expect(page).toHaveURL(`${docsBasePath}/api-reference/`)
})

test("versioned agent onboarding is available in HTML and machine-readable documentation", async ({
  page,
  request,
}) => {
  await page.goto(gettingStartedPath)
  await page.getByRole("link", { name: "Agent Instructions", exact: true }).last().click()
  await expect(page).toHaveURL(`${docsBasePath}/guide/agent-instructions/`)
  await expect(page.getByRole("heading", { level: 1, name: "Agent Instructions" })).toBeVisible()

  const agent = await request.get("/agent.md")
  expect(agent.ok()).toBe(true)
  const entry = await agent.text()
  expect(entry).toContain("# Set up Ardo with a coding agent")
  const versionedInstructions = "https://ardo-docs.dev/v7/en/guide/agent-instructions.md"
  expect(entry).toContain(versionedInstructions)
  const markdown = await request.get(new URL(versionedInstructions).pathname)
  expect(markdown.ok()).toBe(true)
  expect(await markdown.text()).toContain("## Match the Version First")

  const index = await request.get(`/llms.txt`)
  expect(index.ok()).toBe(true)
  const indexText = await index.text()
  const header = indexText.split("\n").slice(0, 10).join("\n")
  expect(header).toContain("Current documentation version: 7.x (v7).")
  expect(header).toContain(versionedInstructions)
  expect(header).toContain("https://ardo-docs.dev/.well-known/agent-skills/index.json")
  expect(indexText).toContain("https://ardo-docs.dev/v5/llms.txt")
  expect(indexText).toContain("https://ardo-docs.dev/llms-full.txt")
  const section = await request.get("/guide/llms-full.txt")
  expect(section.ok()).toBe(true)
  expect(await section.text()).toContain("## Make your docs agent-ready")
  const full = await request.get(`/llms-full.txt`)
  expect(full.ok()).toBe(true)
  const instructions = await full.text()
  expect(instructions).toContain("\n### Match the Version First\n")
  expect(instructions).toContain("examples/basic")
  for (const removed of ["library", "monorepo", "content-sources", "github-pages"]) {
    expect(instructions).not.toContain(`examples/${removed}`)
  }

  // The former Basic Example page redirects to its section of the instructions.
  await page.goto("/v7/guide/reference-projects")
  await expect(page).toHaveURL(`${docsBasePath}/guide/agent-instructions/`)
  await expect(page.getByRole("heading", { level: 2, name: "The Basic Example" })).toBeVisible()
})

test("a built page hydrates from its own preloaded chunk without the loader table", async ({
  page,
  request,
}) => {
  const requests: string[] = []
  page.on("request", (sent) => requests.push(new URL(sent.url()).pathname))
  await page.emulateMedia({ colorScheme: "light" })
  await page.goto(gettingStartedPath)

  const data = await page.locator("#ardo-app").getAttribute("data-ardo-page")
  const pageModule = (JSON.parse(data ?? "{}") as { module?: string }).module ?? ""
  expect(pageModule).toMatch(/^\/assets\/.+\.js$/u)
  await expect(page.locator(`link[rel="modulepreload"][href="${pageModule}"]`)).toHaveCount(1)
  // The theme toggle responds only once the page has hydrated.
  await page.getByRole("button", { name: "Switch to light theme", exact: true }).click()
  await page.getByRole("button", { name: "Switch to dark theme", exact: true }).click()
  await expect(page.locator("html")).toHaveClass(/dark/)
  await expect.poll(() => requests.filter((pathname) => pathname === pageModule)).toHaveLength(1)

  // The served entry names exactly one loader chunk, which exists but was never requested.
  const entry = (await page.locator('script[type="module"][src]').getAttribute("src")) ?? ""
  expect(entry).toMatch(/^\/assets\/entry-client-[^/]+\.js$/u)
  const entryResponse = await request.get(entry)
  const entrySource = await entryResponse.text()
  const loaderChunks = new Set(entrySource.match(/page-loaders-[\w-]+\.js/gu))
  expect(loaderChunks.size).toBe(1)
  const loaderChunk = `/assets/${[...loaderChunks][0] ?? ""}`
  const loaderResponse = await request.get(loaderChunk)
  expect(loaderResponse.ok()).toBe(true)
  expect(requests).toContain(entry)
  expect(requests).not.toContain(loaderChunk)
})

test("a built page loads only its section's sidebar and hydrates it unchanged", async ({
  page,
}) => {
  const requests: string[] = []
  const consoleErrors: string[] = []
  page.on("request", (request) => requests.push(new URL(request.url()).pathname))
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text())
  })
  await page.emulateMedia({ colorScheme: "light" })
  await page.goto(gettingStartedPath)

  const data = await page.locator("#ardo-app").getAttribute("data-ardo-page")
  expect((JSON.parse(data ?? "{}") as { sidebars?: string[] }).sidebars).toEqual(["en:guide"])
  const preload = page.locator('link[rel="modulepreload"][href*="generated-sidebars"]')
  await expect(preload).toHaveCount(1)
  const sidebarChunk = (await preload.getAttribute("href")) ?? ""
  const navigation = page.getByRole("navigation", { name: "Docs navigation" }).first()
  const serverRendered = await navigation.innerHTML()
  expect(serverRendered).toContain("Getting Started")

  // The theme toggle responds only once the page has hydrated.
  await page.getByRole("button", { name: "Switch to light theme", exact: true }).click()
  await page.getByRole("button", { name: "Switch to dark theme", exact: true }).click()
  await expect(page.locator("html")).toHaveClass(/dark/)
  expect(await navigation.innerHTML()).toBe(serverRendered)
  expect(requests.filter((pathname) => pathname.includes("generated-sidebars"))).toEqual([
    sidebarChunk,
  ])
  expect(consoleErrors.filter((message) => !message.includes("favicon"))).toEqual([])
})

test("built docs persist the selected theme and navigate search by keyboard", async ({ page }) => {
  const consoleErrors: string[] = []
  page.on("console", (message) => {
    if (message.type() === "error") {
      consoleErrors.push(message.text())
    }
  })

  await page.emulateMedia({ colorScheme: "light" })
  await page.goto(gettingStartedPath)

  await expect(page.getByRole("heading", { level: 1, name: "Getting Started" })).toBeVisible()

  await page.getByRole("button", { name: "Switch to light theme", exact: true }).click()
  await page.getByRole("button", { name: "Switch to dark theme", exact: true }).click()
  await expect(page.locator("html")).toHaveClass(/dark/)
  await page.reload()
  await expect(page.locator("html")).toHaveClass(/dark/)
  await expect(
    page.getByRole("button", { name: "Switch to system theme", exact: true })
  ).toBeVisible()

  const searchInput = page.getByRole("combobox", { name: "Search" }).last()
  await page.keyboard.press("ControlOrMeta+k")
  await expect(searchInput).toBeFocused()
  await searchInput.fill("markdown")
  await expect(page.getByRole("option", { name: /Markdown/ }).first()).toBeVisible()
  await searchInput.press("ArrowDown")
  const selected = page.getByRole("listbox", { name: "Search results" }).getByRole("option").nth(1)
  await expect(selected).toHaveAttribute("aria-selected", "true")
  const target = (await selected.getAttribute("href")) ?? ""
  expect(target).toMatch(/^\/v7\/en\/guide\//)
  await searchInput.press("Enter")
  await expect(page).toHaveURL(new URL(target, page.url()).href)

  expect(consoleErrors.filter((message) => !message.includes("favicon"))).toEqual([])
})

test("mobile docs navigation opens as a dialog and restores route navigation", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 })
  await page.goto(gettingStartedPath)

  await expect(page.getByRole("heading", { level: 1, name: "Getting Started" })).toBeVisible()
  const trigger = page.getByRole("banner").last().getByRole("button", { name: "Toggle menu" })
  await trigger.click()
  const menu = page.getByRole("dialog", { name: /Ardo navigation menu/ })
  await expect(menu).toBeVisible()
  await expect(menu.getByRole("link", { name: "Getting Started", exact: true })).toBeFocused()

  await page.keyboard.press("Escape")
  await expect(menu).toBeHidden()
  await expect(trigger).toBeFocused()
  await trigger.press("Enter")
  await expect(menu).toBeVisible()

  await menu.getByRole("link", { name: "Markdown & MDX" }).click()

  await expect(page).toHaveURL(/\/v7\/en\/guide\/markdown/)
  await expect(menu).toBeHidden()
})

for (const width of [1120, 390]) {
  test(`compact page outline supports keyboard expansion and section navigation at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.goto(gettingStartedPath)
    const outline = page.locator(".ardo-page-outline")
    const summary = outline.locator("summary")
    await expect(summary).toBeVisible()
    await expect(outline).not.toHaveAttribute("open")

    await summary.press("Enter")
    await expect(outline).toHaveAttribute("open")
    await outline.getByRole("link", { name: "Production Build", exact: true }).click()

    await expect(page).toHaveURL(/#production-build$/)
    await expect
      .poll(() =>
        page.locator("#production-build").evaluate((element) => {
          const bounds = element.getBoundingClientRect()
          return bounds.top >= 0 && bounds.bottom <= window.innerHeight
        })
      )
      .toBe(true)
  })
}

test("the default docs layout keeps its viewport-owned main scroll region", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto(gettingStartedPath)

  const main = page.locator("#main-content")
  await expect(main).toHaveCSS("overflow-y", "auto")

  const scrollState = await page.evaluate(() => {
    const mainElement = document.querySelector("#main-content")
    return {
      documentHeight: document.documentElement.scrollHeight,
      mainClientHeight: mainElement?.clientHeight ?? 0,
      mainScrollHeight: mainElement?.scrollHeight ?? 0,
      viewportHeight: window.innerHeight,
    }
  })
  expect(scrollState.mainScrollHeight).toBeGreaterThan(scrollState.mainClientHeight)
  expect(scrollState.documentHeight).toBeLessThanOrEqual(scrollState.viewportHeight + 1)
})

test("native Markdown fences render visible line numbers and highlighted lines", async ({
  page,
}) => {
  await page.goto(`${docsBasePath}/guide/markdown`)

  const numberedBlock = page.locator('[data-lang="typescript"]').filter({
    hasText: "const first = 1",
  })
  const firstLine = numberedBlock.locator('.line[data-ln="1"]')
  await expect(firstLine).toHaveCount(1)
  await expect(firstLine).toBeVisible()
  await expect(firstLine).toContainText("const first = 1")

  const highlightBlock = page.locator('[data-lang="typescript"]').filter({
    hasText: "function example()",
  })
  const highlightedLine = highlightBlock.locator('.line[data-line="2"].highlighted')
  const ordinaryLine = highlightBlock.locator('.line[data-line="3"]')
  await expect(highlightedLine).toHaveCount(1)
  await expect(ordinaryLine).toHaveCount(1)

  const lineNumberStyles = await firstLine.evaluate((element) => {
    const line = getComputedStyle(element)
    const number = getComputedStyle(element, "::before")
    const bounds = element.getBoundingClientRect()
    return {
      display: line.display,
      height: bounds.height,
      opacity: line.opacity,
      visibility: line.visibility,
      width: bounds.width,
      number: {
        color: number.color,
        content: number.content,
        display: number.display,
        fontSize: number.fontSize,
        opacity: number.opacity,
        visibility: number.visibility,
        width: number.width,
      },
    }
  })
  const highlightedStyles = await highlightedLine.evaluate((element) => {
    const computed = getComputedStyle(element)
    return {
      backgroundColor: computed.backgroundColor,
      borderLeftColor: computed.borderLeftColor,
      borderLeftStyle: computed.borderLeftStyle,
      borderLeftWidth: computed.borderLeftWidth,
    }
  })
  const ordinaryStyles = await ordinaryLine.evaluate((element) => {
    const computed = getComputedStyle(element)
    return {
      backgroundColor: computed.backgroundColor,
      borderLeftColor: computed.borderLeftColor,
    }
  })

  expect.soft(lineNumberStyles.display).not.toBe("none")
  expect.soft(lineNumberStyles.visibility).toBe("visible")
  expect.soft(Number(lineNumberStyles.opacity)).toBeGreaterThan(0)
  expect.soft(lineNumberStyles.width).toBeGreaterThan(0)
  expect.soft(lineNumberStyles.height).toBeGreaterThan(0)
  expect.soft(lineNumberStyles.number.content).toBe('"1"')
  expect.soft(lineNumberStyles.number.display).not.toBe("none")
  expect.soft(lineNumberStyles.number.visibility).toBe("visible")
  expect.soft(Number(lineNumberStyles.number.opacity)).toBeGreaterThan(0)
  expect.soft(Number.parseFloat(lineNumberStyles.number.width)).toBeGreaterThan(0)
  expect.soft(Number.parseFloat(lineNumberStyles.number.fontSize)).toBeGreaterThan(0)
  expect.soft(lineNumberStyles.number.color).not.toBe("rgba(0, 0, 0, 0)")
  expect.soft(highlightedStyles.backgroundColor).not.toBe("rgba(0, 0, 0, 0)")
  expect.soft(highlightedStyles.borderLeftColor).not.toBe("rgba(0, 0, 0, 0)")
  expect.soft(highlightedStyles.backgroundColor).not.toBe(ordinaryStyles.backgroundColor)
  expect.soft(highlightedStyles.borderLeftColor).not.toBe(ordinaryStyles.borderLeftColor)
  expect.soft(highlightedStyles.borderLeftWidth).toBe("3px")
  expect.soft(highlightedStyles.borderLeftStyle).toBe("solid")
})

test("code lines keep a single horizontal gutter", async ({ page }) => {
  for (const [path, selector] of [
    [`${docsBasePath}/guide/markdown`, ".ardo-shiki pre"],
    [`${docsBasePath}/guide/components`, "#gallery-code pre"],
  ]) {
    await page.goto(path)
    const pre = page.locator(selector).first()
    const line = pre.locator("code > span").first()
    await expect(line).toBeVisible()
    const gutter = await line.evaluate((element) => {
      const block = element.closest("pre")!
      const preStyle = getComputedStyle(block)
      const lineStyle = getComputedStyle(element)
      const text = element.querySelector("span")!
      const range = document.createRange()
      range.selectNodeContents(text)
      return {
        lineOffset: element.getBoundingClientRect().left - block.getBoundingClientRect().left,
        textOffset: range.getBoundingClientRect().left - block.getBoundingClientRect().left,
        padding: Number.parseFloat(preStyle.paddingLeft),
        border: Number.parseFloat(lineStyle.borderLeftWidth),
      }
    })
    expect.soft(gutter.lineOffset, path).toBeCloseTo(0)
    expect.soft(gutter.textOffset, path).toBeCloseTo(gutter.padding + gutter.border)
  }
})

test("consumer CSS overrides Ardo even before its stylesheet, on every page", async ({ page }) => {
  // Every document gets the override ahead of Ardo's stylesheet, as a site's own
  // CSS would arrive. Ardo's styles sit in a cascade layer, so order cannot matter.
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style")
      style.textContent = ".ardo-footer { background-color: rgb(12, 34, 56); }"
      document.head.prepend(style)
    })
  })
  await page.goto(gettingStartedPath)
  await expect(page.locator(".ardo-footer")).toHaveCSS("background-color", "rgb(12, 34, 56)")
  await page.locator(`a[href="${docsBasePath}/guide/markdown/"]`).first().click()
  await expect(page).toHaveURL(new RegExp(`${docsBasePath}/guide/markdown/$`))
  await expect(page.locator(".ardo-footer")).toHaveCSS("background-color", "rgb(12, 34, 56)")
})

test("package manager selection syncs across Getting Started, Components, and reload", async ({
  page,
}) => {
  const errors: string[] = []
  page.on("pageerror", (error) => errors.push(error.message))
  await page.goto(`${gettingStartedPath}/`)
  const guideTabs = page.getByRole("article").getByRole("tablist")
  const first = guideTabs.first()
  await first.getByRole("tab", { name: "pnpm", exact: true }).click()
  await expect(guideTabs.getByRole("tab", { name: "pnpm", selected: true })).toHaveCount(6)
  await page.reload()
  await expect(guideTabs.getByRole("tab", { name: "pnpm", selected: true })).toHaveCount(6)

  await page.goto(`${docsBasePath}/guide/components/`)
  const tabsExample = page.locator("#gallery-tabs")
  const packageManagersExample = page.locator("#gallery-package-managers")
  await expect(tabsExample.getByRole("tab", { name: "pnpm", selected: true })).toBeVisible()
  await packageManagersExample.getByRole("tab", { name: "npm", exact: true }).click()
  await expect(tabsExample.getByRole("tabpanel", { name: "npm", exact: true })).toContainText(
    "npm install ardo"
  )
  await page.goto(`${gettingStartedPath}/`)
  await expect(guideTabs.getByRole("tab", { name: "npm", selected: true })).toHaveCount(6)
  expect(errors).toStrictEqual([])
})
