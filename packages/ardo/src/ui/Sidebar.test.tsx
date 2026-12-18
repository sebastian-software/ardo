// @vitest-environment jsdom

import type { ReactNode } from "react"
import type { SidebarItem } from "../config/types"

import { act, render } from "@testing-library/react"
import { hydrateRoot, type Root } from "react-dom/client"
import { renderToStaticMarkup, renderToString } from "react-dom/server"
import { ArdoPageProvider } from "../runtime/page"
import { describe, expect, it, vi } from "vitest"

import { ArdoProvider, ArdoSiteConfigProvider } from "../runtime/hooks"
import { getPrevNextLinks } from "../runtime/sidebar-utils"
import { createGeneratedSidebarSections } from "./generated-sections"
import { ArdoGeneratedSidebar } from "./GeneratedSidebar"
import {
  ArdoSidebar,
  ArdoSidebarGroup,
  ArdoSidebarLink,
  ArdoSidebarSection,
  resolveArdoSidebarNavigation,
} from "./Sidebar"
import { resolveArdoLabels } from "./labels"
import { alignSidebarLink, SIDEBAR_SCROLL_SCRIPT } from "./sidebar-scroll"

vi.mock("virtual:ardo/generated-sidebars", () => ({
  sections: {
    "de:guide": "/de/guide/start",
    "en:guide": "/en/guide/start",
    adr: "/adr",
    api: "/api-reference",
    deep: "/deep/a/b/leaf",
    flat: "/intro",
    guide: "/guide/getting-started",
  },
  loaders: {},
  sidebars: {
    "de:guide": [{ text: "Einstieg", to: "/de/guide/start" }],
    "en:guide": [{ text: "Start", to: "/en/guide/start" }],
    adr: [
      {
        text: "Architecture Decision Records",
        to: "/adr",
        items: [{ text: "ADR-0003", to: "/adr/0003-bitmask-hashing" }],
      },
    ],
    api: [{ text: "API", items: [{ text: "Reference", to: "/api-reference" }] }],
    deep: [
      {
        text: "Deep",
        collapsed: true,
        items: [
          {
            text: "Level 2",
            items: [{ text: "Level 3", items: [{ text: "Leaf", to: "/deep/a/b/leaf" }] }],
          },
        ],
      },
    ],
    flat: [
      { text: "Intro", to: "/intro" },
      { text: "Setup", to: "/setup" },
    ],
    guide: [
      {
        text: "Guide",
        collapsed: true,
        items: [{ text: "Getting Started", to: "/guide/getting-started" }],
      },
    ],
  },
}))

function renderSidebar(children: ReactNode, currentPath = "/guide/getting-started"): string {
  return renderToStaticMarkup(
    <ArdoPageProvider path={currentPath}>
      <ArdoProvider config={{ title: "Docs" }} sidebar={[]}>
        <ArdoSidebar>{children}</ArdoSidebar>
      </ArdoProvider>
    </ArdoPageProvider>
  )
}

function generatedSection(section: string, to = `/${section}`) {
  return (
    <ArdoSidebarSection id={section} label={section} to={to}>
      <ArdoGeneratedSidebar section={section} />
    </ArdoSidebarSection>
  )
}

const headerClass = (view: string) => {
  const header = (view.match(/<div [^>]*>/g) ?? []).find((tag) => tag.includes("sidebarNodeHeader"))
  return /class="([^"]*)"/.exec(header ?? "")?.[1] ?? ""
}

describe("ArdoSidebar", () => {
  it.each(["flat", "guide", "api"])(
    "renders valid lists for generated %s navigation",
    (section) => {
      const document = new DOMParser().parseFromString(
        renderSidebar(generatedSection(section)),
        "text/html"
      )
      expect(document.querySelectorAll(".ardo-sidebar-nav > ul")).toHaveLength(1)
      expect(document.querySelectorAll(".ardo-sidebar-nav ul > :not(li)")).toHaveLength(0)
    }
  )

  it("preserves manual items mixed with generated navigation in the same list", () => {
    const view = renderSidebar(
      <ArdoSidebarSection id="guide" label="Guide" to="/guide">
        <ArdoGeneratedSidebar section="flat" />
        <ArdoSidebarGroup title="More">
          <ArdoSidebarLink to="/custom">Custom guide</ArdoSidebarLink>
        </ArdoSidebarGroup>
      </ArdoSidebarSection>
    )
    const document = new DOMParser().parseFromString(view, "text/html")

    expect(document.querySelectorAll(".ardo-sidebar-nav > ul > li")).toHaveLength(3)
    expect(document.querySelectorAll(".ardo-sidebar-nav ul > :not(li)")).toHaveLength(0)
    expect(view).toContain("Custom guide")
  })

  it("connects collapsed generated group toggles to inert content", () => {
    const view = renderSidebar(generatedSection("guide"), "/guide/other")
    const toggle =
      /<button[^>]*aria-expanded="false"[^>]*aria-controls="([^"]+)"[^>]*aria-label="Expand Guide"/.exec(
        view
      )

    expect(toggle).not.toBeNull()
    expect(view).toContain(`id="${toggle?.[1]}"`)
    expect(view).toContain('aria-hidden="true"')
    expect(view).toContain("inert")
  })

  it("opens a collapsed group on a page inside it", () => {
    const generated = renderSidebar(generatedSection("guide"))
    const manual = renderSidebar(
      <ArdoSidebarSection id="guide" label="Guide" to="/guide/getting-started">
        <ArdoSidebarGroup title="Guide" collapsed>
          <ArdoSidebarLink to="/guide/getting-started">Getting Started</ArdoSidebarLink>
        </ArdoSidebarGroup>
      </ArdoSidebarSection>
    )

    for (const view of [generated, manual]) {
      expect(view).toContain('aria-label="Collapse Guide"')
      expect(view).not.toContain('aria-label="Expand Guide"')
      expect(view).toContain('data-collapsed="false"')
    }
  })

  it("opens a collapsed group when its link differs from the page only by a trailing slash", () => {
    const view = renderSidebar(
      <ArdoSidebarSection id="guide" label="Guide" to="/guide/getting-started">
        <ArdoSidebarGroup title="Guide" collapsed>
          <ArdoSidebarLink to="/guide/getting-started/">Getting Started</ArdoSidebarLink>
        </ArdoSidebarGroup>
      </ArdoSidebarSection>
    )

    expect(view).toContain('aria-current="page"')
    expect(view).toContain('aria-label="Collapse Guide"')
    expect(view).not.toContain("inert")
  })

  it("opens a collapsed generated group on a page nested deeper than its grandchildren", () => {
    const view = renderSidebar(generatedSection("deep"), "/deep/a/b/leaf")

    expect(view).toContain('aria-current="page"')
    expect(view).toContain('aria-label="Collapse Deep"')
    expect(view).not.toContain('data-collapsed="true"')
  })

  it("localizes the expand and collapse labels of group toggles", () => {
    const labels = resolveArdoLabels({ sidebar: { expand: "Aufklappen", collapse: "Zuklappen" } })
    const view = renderToStaticMarkup(
      <ArdoPageProvider path="/guide/other">
        <ArdoProvider config={{ title: "Docs" }} sidebar={[]}>
          <ArdoSiteConfigProvider value={{ labels }}>
            <ArdoSidebar>
              <ArdoSidebarSection id="guide" label="Guide" to="/guide">
                <ArdoGeneratedSidebar section="guide" />
                <ArdoSidebarGroup title="Manual" collapsed>
                  <ArdoSidebarLink to="/guide/manual">Manual page</ArdoSidebarLink>
                </ArdoSidebarGroup>
              </ArdoSidebarSection>
            </ArdoSidebar>
          </ArdoSiteConfigProvider>
        </ArdoProvider>
      </ArdoPageProvider>
    )

    expect(view).toContain('aria-label="Aufklappen Guide"')
    expect(view).toContain('aria-label="Aufklappen Manual"')
    expect(view).not.toContain("Expand")
  })

  it("renders manual unlinked groups with a single toggle button", () => {
    const view = renderSidebar(
      <ArdoSidebarSection id="api" label="API" to="/api-reference">
        <ArdoSidebarGroup title="API">
          <ArdoSidebarLink to="/api-reference">Reference</ArdoSidebarLink>
        </ArdoSidebarGroup>
      </ArdoSidebarSection>,
      "/api-reference"
    )

    expect(view.match(/<button/g)).toHaveLength(1)
    expect(view).toContain('aria-expanded="true"')
    expect(view).toContain('aria-label="Collapse API"')
  })

  it("marks only the exact sidebar link as the current page", () => {
    const manual = renderSidebar(
      <ArdoSidebarSection id="guide" label="Guide" to="/guide">
        <ArdoSidebarLink to="/guide">Overview</ArdoSidebarLink>
        <ArdoSidebarLink to="/guide/install">Install</ArdoSidebarLink>
      </ArdoSidebarSection>,
      "/guide/install"
    )
    expect(manual.match(/aria-current="page"/g)).toHaveLength(1)
    expect(manual).toMatch(/aria-current="page"[^>]*href="\/guide\/install\/"/)

    const flat = renderSidebar(generatedSection("flat", "/intro"), "/intro/child")
    expect(flat).not.toContain('aria-current="page"')
    expect(flat).not.toMatch(/class="[^"]*\bactive\b/)
  })

  it("marks a linked generated group node active only on its own page", () => {
    const onOverview = headerClass(renderSidebar(generatedSection("adr"), "/adr"))
    expect(onOverview.split(/\s+/)).toContain("active")

    const onChild = headerClass(renderSidebar(generatedSection("adr"), "/adr/0003-bitmask-hashing"))
    expect(onChild).toContain("child-active")
    expect(onChild.split(/\s+/)).not.toContain("active")
  })

  it("keeps generated flat lists plain, without group headings", () => {
    const view = renderSidebar(generatedSection("flat", "/intro"), "/intro")

    expect(view).not.toContain("sidebarTrunk")
    expect(view).not.toContain("sidebarNodeHeader")
  })

  it("uses typographic group headings without repeated tree icons", () => {
    const view = renderSidebar(generatedSection("api", "/api-reference"), "/api-reference")

    expect(view).toContain("sidebarNodeHeader")
    expect(view).not.toContain("sidebarTrunk")
  })

  it("renders section tabs with visible labels and catalog icons", () => {
    const view = renderSidebar(
      <>
        {generatedSection("guide")}
        {generatedSection("api", "/api-reference")}
      </>
    )

    expect(view).toContain('aria-label="Documentation sections"')
    expect(view).toMatch(/<a [^>]*aria-current="true"[^>]*href="\/guide\/"/)
    expect(view).toMatch(
      /href="\/api-reference\/"[^>]*>.*?<svg[^>]*data-icon="api".*?<span>api<\/span>/
    )
    expect(view).toMatch(
      /href="\/guide\/"[^>]*>.*?<svg[^>]*data-icon="guide".*?<span>guide<\/span>/
    )
  })

  it("renders unknown sections as text-only tabs", () => {
    const view = renderSidebar(
      <>
        {generatedSection("guide")}
        {generatedSection("flat", "/intro")}
      </>
    )

    expect(view).toMatch(/href="\/intro\/"[^>]*><span[^>]*><span>flat<\/span>/)
  })

  it("lets an explicit icon replace or drop the catalog icon", () => {
    const view = renderSidebar(
      <>
        <ArdoSidebarSection id="guide" label="Guide" to="/guide" icon={<i data-icon="custom" />}>
          <ArdoSidebarLink to="/guide/getting-started">Getting Started</ArdoSidebarLink>
        </ArdoSidebarSection>
        <ArdoSidebarSection id="api" label="API" to="/api-reference" icon={null}>
          <ArdoSidebarLink to="/api-reference">API Reference</ArdoSidebarLink>
        </ArdoSidebarSection>
      </>
    )

    expect(view).toContain('data-icon="custom"')
    expect(view).not.toContain('data-icon="guide"')
    expect(view).not.toContain('data-icon="api"')
  })

  it("generates one section per route folder in catalog order", () => {
    const view = renderSidebar(createGeneratedSidebarSections({}, "/guide/getting-started"))
    const tabs = view.slice(0, view.indexOf("</nav>"))
    const labels = [...tabs.matchAll(/<span>([^<]+)<\/span><\/span><\/a>/g)].map(
      (match) => match[1]
    )

    expect(labels).toStrictEqual(["Guide", "API", "ADRs", "Deep", "Flat"])
    expect(tabs).toContain('href="/guide/getting-started/"')
    expect(tabs).toContain('href="/adr/"')
  })

  it("puts sidebar.sectionOrder ahead of the catalog order", () => {
    const view = renderSidebar(
      createGeneratedSidebarSections(
        { sidebar: { sectionOrder: ["flat"] } },
        "/guide/getting-started"
      )
    )
    const tabs = view.slice(0, view.indexOf("</nav>"))
    const labels = [...tabs.matchAll(/<span>([^<]+)<\/span><\/span><\/a>/g)].map(
      (match) => match[1]
    )

    expect(labels).toStrictEqual(["Flat", "Guide", "API", "ADRs", "Deep"])
    expect(tabs).toMatch(/aria-current="true"[^>]*href="\/guide\/getting-started\/"/)
  })

  it("leaves out the tabs when there is only one section", () => {
    const view = renderSidebar(generatedSection("guide"))

    expect(view).not.toContain("ardo-sidebar-tabs")
    expect(view).toContain("Getting Started")
  })

  it("switches the sidebar panel to the active section", () => {
    const view = renderSidebar(
      <>
        <ArdoSidebarSection id="guide" label="Guide" to="/guide">
          <ArdoSidebarLink to="/guide/getting-started">Getting Started</ArdoSidebarLink>
        </ArdoSidebarSection>
        <ArdoSidebarSection id="api" label="API" to="/api-reference">
          <ArdoSidebarLink to="/api-reference">API Reference</ArdoSidebarLink>
        </ArdoSidebarSection>
      </>,
      "/api-reference"
    )

    expect(view).toContain("API Reference")
    expect(view).not.toContain("Getting Started")
  })
})

class FakeResizeObserver {
  static active = new Set<FakeResizeObserver>()
  static notify() {
    for (const observer of FakeResizeObserver.active) observer.callback([], observer)
  }
  readonly callback: ResizeObserverCallback
  constructor(callback: ResizeObserverCallback) {
    this.callback = callback
  }
  observe() {
    FakeResizeObserver.active.add(this)
  }
  unobserve() {
    FakeResizeObserver.active.delete(this)
  }
  disconnect() {
    FakeResizeObserver.active.delete(this)
  }
}

function runSidebarScrollScript(linkBox: { top: number; bottom: number }, scrollTop = 0) {
  document.body.innerHTML = `<aside><nav class="ardo-sidebar-nav"><a href="/a" aria-current="page">A</a></nav></aside><script></script>`
  const nav = document.querySelector<HTMLElement>("nav")!
  const link = document.querySelector("a")!
  Object.defineProperty(nav, "clientHeight", { configurable: true, value: 600 })
  nav.scrollTop = scrollTop
  nav.getBoundingClientRect = () => ({ top: 100, bottom: 700, height: 600 }) as DOMRect
  link.getBoundingClientRect = () => ({ ...linkBox, height: 30 }) as DOMRect
  const script = document.querySelector("script")
  vi.spyOn(document, "currentScript", "get").mockReturnValue(script)
  // oxlint-disable-next-line no-new-func -- runs the inline script as the browser would
  new Function(SIDEBAR_SCROLL_SCRIPT)()
  vi.restoreAllMocks()
  return nav.scrollTop
}

describe("pre-paint sidebar scrolling", () => {
  const sidebar = (
    <ArdoPageProvider path="/guide/getting-started">
      <ArdoProvider config={{ title: "Docs" }} sidebar={[]}>
        <ArdoSidebar>
          <ArdoSidebarLink to="/guide/getting-started">Getting Started</ArdoSidebarLink>
        </ArdoSidebar>
      </ArdoProvider>
    </ArdoPageProvider>
  )

  it("places the scroll script right after the sidebar in server markup", () => {
    vi.stubEnv("SSR", true)
    expect(renderToStaticMarkup(sidebar)).toContain(
      `</aside><script>${SIDEBAR_SCROLL_SCRIPT}</script>`
    )
    vi.unstubAllEnvs()
  })

  it("leaves the script's code out of client builds, which hydrate the server's copy", () => {
    vi.stubEnv("SSR", false)
    expect(renderToStaticMarkup(sidebar)).toContain("</aside><script></script>")
    vi.unstubAllEnvs()
  })

  it("creates no inert script when the sidebar renders on the client", () => {
    vi.stubGlobal("ResizeObserver", FakeResizeObserver)
    const view = render(sidebar)
    expect(view.container.querySelector("script")).toBeNull()
    view.unmount()
    vi.unstubAllGlobals()
  })

  it("falls back to aligning the link once the hidden sidebar gets a height", () => {
    vi.stubGlobal("ResizeObserver", FakeResizeObserver)
    const view = render(sidebar)
    const nav = view.container.querySelector<HTMLElement>(".ardo-sidebar-nav")!
    const link = nav.querySelector<HTMLElement>('a[aria-current="page"]')!
    nav.getBoundingClientRect = () => ({ top: 100, bottom: 700, height: 600 }) as DOMRect
    link.getBoundingClientRect = () => ({ top: 1246, bottom: 1276, height: 30 }) as DOMRect

    // Hidden below the desktop breakpoint: nothing to align yet.
    FakeResizeObserver.notify()
    expect(nav.scrollTop).toBe(0)

    Object.defineProperty(nav, "clientHeight", { configurable: true, value: 600 })
    FakeResizeObserver.notify()
    expect(nav.scrollTop).toBe(946)

    // Aligning happens once; later resizes leave the reader's scroll position alone.
    nav.scrollTop = 0
    FakeResizeObserver.notify()
    expect(nav.scrollTop).toBe(0)
    view.unmount()
    vi.unstubAllGlobals()
  })

  it("keeps the reader's scrolling when the script already aligned the sidebar", () => {
    vi.stubGlobal("ResizeObserver", FakeResizeObserver)
    const errors = vi.spyOn(console, "error").mockImplementation(vi.fn())
    const container = document.createElement("div")
    container.innerHTML = renderToString(sidebar)
    document.body.append(container)
    const nav = container.querySelector<HTMLElement>(".ardo-sidebar-nav")!
    const link = nav.querySelector<HTMLElement>('a[aria-current="page"]')!
    // The script aligned the nav, then the reader scrolled it before the bundles arrived.
    nav.dataset.aligned = ""
    nav.scrollTop = 100
    Object.defineProperty(nav, "clientHeight", { configurable: true, value: 600 })
    nav.getBoundingClientRect = () => ({ top: 100, bottom: 700, height: 600 }) as DOMRect
    link.getBoundingClientRect = () => ({ top: 1146, bottom: 1176, height: 30 }) as DOMRect

    let root: Root | undefined
    act(() => {
      root = hydrateRoot(container, sidebar)
    })
    FakeResizeObserver.notify()

    expect(nav.scrollTop).toBe(100)
    expect(errors).not.toHaveBeenCalled()
    act(() => root?.unmount())
    container.remove()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it("moves a link below the fold into the upper third", () => {
    expect(runSidebarScrollScript({ top: 1246, bottom: 1276 })).toBe(946)
    expect(document.querySelector<HTMLElement>("nav")!.dataset.aligned).toBe("")
  })

  it("leaves a visible link where it is", () => {
    expect(runSidebarScrollScript({ top: 400, bottom: 430 }, 0)).toBe(0)
  })
})

function align(
  link: { top: number; bottom: number },
  { scrollTop = 0, alignIfVisible = false } = {}
): number {
  const nav = { scrollTop, getBoundingClientRect: () => ({ top: 100, bottom: 700, height: 600 }) }
  alignSidebarLink(
    nav as unknown as Element,
    { getBoundingClientRect: () => ({ ...link, height: 30 }) } as unknown as Element,
    alignIfVisible
  )
  return nav.scrollTop
}

describe("alignSidebarLink", () => {
  it("leaves a fully visible active link alone", () => {
    expect(align({ top: 400, bottom: 430 })).toBe(0)
  })
  it("can align a fully visible active link with the upper third", () => {
    expect(align({ top: 400, bottom: 430 }, { alignIfVisible: true })).toBe(100)
  })
  it("scrolls a link below the fold into the upper third", () => {
    expect(align({ top: 1246, bottom: 1276 })).toBe(946)
  })
  it("scrolls back up to a link above the visible area without going negative", () => {
    expect(align({ top: 40, bottom: 70 }, { scrollTop: 50 })).toBe(0)
  })
})

it("reads prev/next and breadcrumb labels from markup inside a sidebar link", () => {
  const { items } = resolveArdoSidebarNavigation(
    <ArdoSidebar>
      <ArdoSidebarLink to="/guide/config">
        <code>ardo()</code> options
      </ArdoSidebarLink>
      <ArdoSidebarLink to="/guide/intro">
        <span>
          Getting <em>started</em>
        </span>
      </ArdoSidebarLink>
      <ArdoSidebarLink to="/guide/empty">
        <span />
      </ArdoSidebarLink>
    </ArdoSidebar>,
    "/guide/intro"
  )

  expect(items.map((item) => item.text)).toStrictEqual([
    "ardo() options",
    "Getting started",
    "Untitled",
  ])
})

it("uses the same localized generated items for the visible sidebar and page navigation", () => {
  const children = (
    <ArdoSidebarGroup title="Guide">
      <ArdoGeneratedSidebar section="guide" />
    </ArdoSidebarGroup>
  )
  const currentPath = "/de/guide/en/example"
  const { items } = resolveArdoSidebarNavigation(<ArdoSidebar>{children}</ArdoSidebar>, currentPath)
  expect(items).toStrictEqual([
    {
      text: "Guide",
      items: [{ text: "Einstieg", to: "/de/guide/start" }],
      to: undefined,
      collapsed: undefined,
    },
  ])
  const html = renderSidebar(children, currentPath)
  expect(html).toContain("Einstieg")
  expect(html).not.toContain('href="/en/guide/start/"')
})

it("uses transformed labels, badges, and ordering in the sidebar and page navigation", () => {
  const child = (
    <ArdoGeneratedSidebar
      section="flat"
      transform={(items) => [
        { ...items[1], text: "Configure", badge: "Beta", className: "setup-item" },
        { text: "Roadmap", href: "https://example.com/roadmap" },
      ]}
    />
  )
  const html = renderSidebar(child, "/setup")
  expect(html).toContain("Configure")
  expect(html).toContain("Beta")
  expect(html).toContain("setup-item")
  expect(html).not.toContain("Intro")
  expect(html).toContain('href="https://example.com/roadmap"')
  const { items: resolved } = resolveArdoSidebarNavigation(
    <ArdoSidebar>{child}</ArdoSidebar>,
    "/setup"
  )
  expect(getPrevNextLinks(resolved, "/setup")).toMatchObject({ next: { text: "Roadmap" } })
})

function decorateFirstChild(items: readonly SidebarItem[]) {
  const child = items[0].items?.[0]
  if (child != null) child.badge = "Preview"
  return items
}

it("isolates nested edits made by a transform from later sidebar renders", () => {
  expect(
    renderSidebar(<ArdoGeneratedSidebar section="guide" transform={decorateFirstChild} />)
  ).toContain("Preview")
  expect(renderSidebar(<ArdoGeneratedSidebar section="guide" />)).not.toContain("Preview")
})

it("selects a section on a complete segment and preserves an external sidebar target", () => {
  const sidebar = (
    <ArdoSidebar>
      <ArdoSidebarSection id="api" label="API" to="/api" match="/api" />
      <ArdoSidebarSection
        id="reference"
        label="Reference"
        to="/api-reference"
        match="/api-reference"
      >
        <ArdoSidebarLink href="https://example.com">Project</ArdoSidebarLink>
      </ArdoSidebarSection>
    </ArdoSidebar>
  )
  const { items, section } = resolveArdoSidebarNavigation(sidebar, "/api-reference/start")
  expect(section?.text).toBe("Reference")
  expect(items).toStrictEqual([{ text: "Project", href: "https://example.com" }])
})

it("keeps authored links but reads no generated sidebar on a fallback without a sidebar", () => {
  const record = vi.fn()
  const sidebar = (
    <ArdoSidebar>
      <ArdoSidebarSection id="guide" label="Guide" to="/guide" match="/guide">
        <ArdoSidebarLink to="/intro">Intro</ArdoSidebarLink>
        <ArdoSidebarLink to="/guide">Guide</ArdoSidebarLink>
        <ArdoGeneratedSidebar section="guide" />
      </ArdoSidebarSection>
    </ArdoSidebar>
  )

  expect(
    resolveArdoSidebarNavigation(sidebar, "/intro", { record, generatedOnFallback: false })
  ).toStrictEqual({
    items: [
      { text: "Intro", to: "/intro" },
      { text: "Guide", to: "/guide" },
    ],
    section: { text: "Guide", to: "/guide" },
  })
  expect(record).not.toHaveBeenCalled()
})

it.each(["/", "/missing"])(
  "gives a page without a sidebar at %s no fallback section it isn't listed in",
  (path) => {
    const record = vi.fn()
    const sidebar = (
      <ArdoSidebar>
        <ArdoSidebarSection id="guide" label="Guide" to="/guide" match="/guide">
          <ArdoSidebarLink to="/intro">Intro</ArdoSidebarLink>
          <ArdoSidebarLink to="/guide">Guide</ArdoSidebarLink>
          <ArdoGeneratedSidebar section="guide" />
        </ArdoSidebarSection>
      </ArdoSidebar>
    )

    expect(
      resolveArdoSidebarNavigation(sidebar, path, { record, generatedOnFallback: false })
    ).toStrictEqual({ items: [] })
    expect(record).not.toHaveBeenCalled()
  }
)
