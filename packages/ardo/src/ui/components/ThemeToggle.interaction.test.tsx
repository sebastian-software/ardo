// @vitest-environment jsdom

import { act, cleanup, render, screen } from "@testing-library/react"
import { renderToString } from "react-dom/server"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { useArdoColorScheme } from "../../runtime"
import { ARDO_THEME_STORAGE_KEY, clearThemeMemory } from "../theme-mode"
import { ArdoThemeToggle } from "./ThemeToggle"

const systemScheme = { dark: false, listeners: new Set<() => void>() }

beforeEach(() => {
  localStorage.clear()
  document.documentElement.className = ""
  systemScheme.dark = false
  systemScheme.listeners.clear()
  vi.stubGlobal("matchMedia", () => ({
    addEventListener: (_type: string, listener: () => void) => systemScheme.listeners.add(listener),
    get matches() {
      return systemScheme.dark
    },
    removeEventListener: (_type: string, listener: () => void) =>
      systemScheme.listeners.delete(listener),
  }))
})

afterEach(() => {
  cleanup()
  clearThemeMemory()
  delete document.documentElement.dataset.ardoTheme
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function Chart() {
  const { mode, resolved } = useArdoColorScheme()
  return <output aria-label="Chart scheme">{`${mode}:${resolved ?? "pending"}`}</output>
}

function CustomToggle() {
  const { canSetMode, setMode } = useArdoColorScheme()
  return (
    <button type="button" disabled={!canSetMode} onClick={() => setMode("light")}>
      Use light
    </button>
  )
}

function changeSystemScheme(dark: boolean) {
  systemScheme.dark = dark
  act(() => {
    for (const listener of systemScheme.listeners) listener()
  })
}

function dispatchStorageChange(key: string | null) {
  act(() => {
    globalThis.dispatchEvent(new StorageEvent("storage", { key }))
  })
}

function renderHeaderAndDrawerToggles() {
  render(
    <>
      <header>
        <ArdoThemeToggle />
      </header>
      <nav>
        <ArdoThemeToggle />
      </nav>
    </>
  )
  const [header, drawer] = screen.getAllByRole("button")
  return { header, drawer }
}

describe("ArdoThemeToggle interactions", () => {
  it("cycles theme modes, applies root classes, and persists the selection", async () => {
    const user = userEvent.setup()
    render(<ArdoThemeToggle />)

    const button = screen.getByRole("button", { name: "Switch to light theme" })

    await user.click(button)
    expect(localStorage.getItem(ARDO_THEME_STORAGE_KEY)).toBe("light")
    expect(document.documentElement.classList.contains("light")).toBe(true)

    await user.click(screen.getByRole("button", { name: "Switch to dark theme" }))
    expect(localStorage.getItem(ARDO_THEME_STORAGE_KEY)).toBe("dark")
    expect(document.documentElement.classList.contains("dark")).toBe(true)

    await user.click(screen.getByRole("button", { name: "Switch to system theme" }))
    expect(localStorage.getItem(ARDO_THEME_STORAGE_KEY)).toBe("system")
    expect(document.documentElement.classList.contains("light")).toBe(true)
  })

  it("keeps every toggle on the page in sync with the chosen theme", async () => {
    const user = userEvent.setup()
    const { header, drawer } = renderHeaderAndDrawerToggles()

    await user.click(drawer)

    expect(header.getAttribute("aria-label")).toBe("Switch to dark theme")
    expect(drawer.getAttribute("aria-label")).toBe("Switch to dark theme")
  })

  it("keeps an explicit choice when the system color scheme changes", async () => {
    const user = userEvent.setup()
    const { drawer } = renderHeaderAndDrawerToggles()

    await user.click(drawer)
    changeSystemScheme(true)

    expect(document.documentElement.classList.contains("light")).toBe(true)
    expect(document.documentElement.classList.contains("dark")).toBe(false)
  })

  it("follows a theme chosen in another tab", () => {
    const { header } = renderHeaderAndDrawerToggles()

    localStorage.setItem(ARDO_THEME_STORAGE_KEY, "dark")
    dispatchStorageChange(ARDO_THEME_STORAGE_KEY)

    expect(header.getAttribute("aria-label")).toBe("Switch to system theme")
    expect(document.documentElement.classList.contains("dark")).toBe(true)
  })
})

function denied(): never {
  throw new DOMException("denied", "SecurityError")
}

describe("useArdoColorScheme", () => {
  it("renders a stable server snapshot, then shares the browser preference with all controls", async () => {
    localStorage.setItem(ARDO_THEME_STORAGE_KEY, "dark")
    const user = userEvent.setup()
    const app = (
      <>
        <Chart />
        <CustomToggle />
        <ArdoThemeToggle />
      </>
    )
    const container = document.createElement("div")
    container.innerHTML = renderToString(app)
    document.body.append(container)
    expect(container.textContent).toContain("system:pending")

    const onRecoverableError = vi.fn()
    render(app, { container, hydrate: true, onRecoverableError })
    const chart = screen.getByLabelText("Chart scheme")
    expect(chart.textContent).toBe("dark:dark")
    expect(onRecoverableError).not.toHaveBeenCalled()

    await user.click(screen.getByRole("button", { name: "Use light" }))
    expect(chart.textContent).toBe("light:light")
    await user.click(screen.getByRole("button", { name: "Switch to dark theme" }))
    expect(chart.textContent).toBe("dark:dark")
    changeSystemScheme(true)
    localStorage.clear()
    dispatchStorageChange(null)
    expect(chart.textContent).toBe("system:dark")
    changeSystemScheme(false)
    expect(chart.textContent).toBe("system:light")
    expect(document.documentElement.classList.contains("light")).toBe(true)
  })

  it("keeps a custom choice across subscribers and system changes if storage is blocked", async () => {
    vi.spyOn(localStorage, "getItem").mockImplementation(denied)
    vi.spyOn(localStorage, "setItem").mockImplementation(denied)
    const user = userEvent.setup()
    const control = render(<CustomToggle />)
    await user.click(screen.getByRole("button", { name: "Use light" }))
    control.unmount()

    render(<Chart />)
    changeSystemScheme(true)
    expect(screen.getByLabelText("Chart scheme").textContent).toBe("light:light")
    expect(document.documentElement.classList.contains("light")).toBe(true)
  })

  it("respects a fixed root layout preference", async () => {
    document.documentElement.dataset.ardoTheme = "system"
    const user = userEvent.setup()
    render(
      <>
        <Chart />
        <CustomToggle />
      </>
    )
    const control = screen.getByRole<HTMLButtonElement>("button", { name: "Use light" })
    expect(control.disabled).toBe(true)
    await user.click(control)
    changeSystemScheme(true)
    expect(screen.getByLabelText("Chart scheme").textContent).toBe("system:dark")
    expect(localStorage.getItem(ARDO_THEME_STORAGE_KEY)).toBeNull()
  })
})
