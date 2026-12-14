// @vitest-environment jsdom
import { act, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { hydrateRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, expect, it, vi } from "vitest"

import { ArdoCodeBlock, ArdoCodeGroup } from "./CodeBlock"
import { ArdoPackageManagers } from "./PackageManagers"
import { ArdoTab, ArdoTabList, ArdoTabPanel, ArdoTabPanels, ArdoTabs } from "./Tabs"

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

function PackageTabs({
  syncKey,
  defaultValue = "pnpm",
}: {
  syncKey?: string
  defaultValue?: string
}) {
  return (
    <ArdoTabs syncKey={syncKey} defaultValue={defaultValue}>
      <ArdoTabList>
        <ArdoTab value="pnpm">pnpm</ArdoTab>
        <ArdoTab value="npm">npm</ArdoTab>
        <ArdoTab value="bun">bun</ArdoTab>
      </ArdoTabList>
      <ArdoTabPanels>
        <ArdoTabPanel value="pnpm">pnpm add</ArdoTabPanel>
        <ArdoTabPanel value="npm">npm install</ArdoTabPanel>
        <ArdoTabPanel value="bun">bun add</ArdoTabPanel>
      </ArdoTabPanels>
    </ArdoTabs>
  )
}

function selectedName(tabList: HTMLElement) {
  return within(tabList).getByRole("tab", { selected: true }).textContent
}

it("synchronizes matching values across component types and leaves focus in the original tablist", async () => {
  const user = userEvent.setup()
  render(
    <>
      <PackageTabs syncKey="manager" />
      <ArdoCodeGroup syncKey="manager" labels="npm commands, pnpm commands">
        <ArdoCodeBlock data-value="npm" code="npm run build" />
        <ArdoCodeBlock data-value="pnpm" code="pnpm build" />
      </ArdoCodeGroup>
      <PackageTabs />
      <PackageTabs syncKey="separate" />
    </>
  )
  const [tabs, code, unsynced, separate] = screen.getAllByRole("tablist")

  await user.click(within(tabs).getByRole("tab", { name: "pnpm" }))
  expect(selectedName(code)).toBe("pnpm commands")
  await user.keyboard("{ArrowRight}")

  const npm = within(tabs).getByRole("tab", { name: "npm" })
  expect(document.activeElement).toBe(npm)
  expect(selectedName(code)).toBe("npm commands")
  expect(selectedName(unsynced)).toBe("pnpm")
  expect(selectedName(separate)).toBe("pnpm")

  await user.keyboard("{End}")
  expect(selectedName(tabs)).toBe("bun")
  expect(selectedName(code)).toBe("npm commands")
  expect(localStorage.getItem("ardo-tab:manager")).toBe("bun")
})

it("applies the package manager saved on another page after hydrating the authored default", async () => {
  const user = userEvent.setup()
  const origin = render(<PackageTabs syncKey="package-manager" />)
  await user.click(screen.getByRole("tab", { name: "pnpm" }))
  expect(localStorage.getItem("ardo-tab:package-manager")).toBe("pnpm")
  origin.unmount()

  const tree = (
    <>
      <ArdoPackageManagers pkg="ardo@6" />
      <ArdoPackageManagers pkg="typescript@6" dev />
    </>
  )
  const container = document.createElement("div")
  container.innerHTML = renderToString(tree)
  document.body.append(container)
  const [first, second] = within(container).getAllByRole("tablist")
  expect(selectedName(first)).toBe("npm")
  expect(selectedName(second)).toBe("npm")

  const recover = vi.fn()
  const root = await act(async () => hydrateRoot(container, tree, { onRecoverableError: recover }))
  try {
    expect(selectedName(first)).toBe("pnpm")
    expect(selectedName(second)).toBe("pnpm")
    await user.click(within(second).getByRole("tab", { name: "npm" }))
    expect(selectedName(first)).toBe("npm")
    expect(localStorage.getItem("ardo-tab:package-manager")).toBe("npm")
    expect(recover).not.toHaveBeenCalled()
  } finally {
    act(() => root.unmount())
    container.remove()
  }
})

it("ignores an unknown saved value and continues to synchronize when storage is blocked", async () => {
  const user = userEvent.setup()
  localStorage.setItem("ardo-tab:limited", "removed-manager")
  render(
    <>
      <PackageTabs syncKey="limited" />
      <PackageTabs syncKey="limited" defaultValue="bun" />
    </>
  )
  const [first, second] = screen.getAllByRole("tablist")
  expect(selectedName(first)).toBe("pnpm")
  expect(selectedName(second)).toBe("bun")

  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new DOMException("Storage is blocked", "SecurityError")
  })
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("Storage is blocked", "SecurityError")
  })
  await user.click(within(first).getByRole("tab", { name: "npm" }))

  expect(selectedName(first)).toBe("npm")
  expect(selectedName(second)).toBe("npm")
})

function CustomTabs() {
  return (
    <ArdoTabList>
      <ArdoTab value="pnpm">pnpm</ArdoTab>
      <ArdoTab value="npm">npm</ArdoTab>
    </ArdoTabList>
  )
}

it("applies a matching saved value to tabs created inside a custom component", () => {
  localStorage.setItem("ardo-tab:custom", "npm")
  render(
    <ArdoTabs syncKey="custom" defaultValue="pnpm">
      <CustomTabs />
      <ArdoTabPanels>
        <ArdoTabPanel value="pnpm">pnpm add</ArdoTabPanel>
        <ArdoTabPanel value="npm">npm install</ArdoTabPanel>
      </ArdoTabPanels>
    </ArdoTabs>
  )
  expect(selectedName(screen.getByRole("tablist"))).toBe("npm")
  expect(screen.getByRole("tabpanel").textContent).toBe("npm install")
})
