// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  ARDO_THEME_STORAGE_KEY,
  clearThemeMemory,
  getArdoThemeBootstrapScript,
  getInitialThemeMode,
  getNextThemeMode,
  resolveThemeBootstrapState,
  storeThemeMode,
} from "./theme-mode"

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

describe("blocked storage", () => {
  it("falls back to system when reading storage throws", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("denied", "SecurityError")
    })

    expect(getInitialThemeMode()).toBe("system")
  })

  it("ignores storage write failures", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("denied", "SecurityError")
    })
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new DOMException("denied", "SecurityError")
    })

    expect(() => storeThemeMode("dark")).not.toThrow()
  })

  it("reads and writes the stored theme when storage is available", () => {
    storeThemeMode("dark")

    expect(localStorage.getItem(ARDO_THEME_STORAGE_KEY)).toBe("dark")
    expect(getInitialThemeMode()).toBe("dark")
  })
})

describe("resolveThemeBootstrapState", () => {
  it("keeps stored user preference in auto mode", () => {
    expect(
      resolveThemeBootstrapState({
        prefersDark: false,
        storedTheme: "dark",
      })
    ).toStrictEqual({
      clearsStorage: false,
      isDark: true,
      theme: "dark",
    })
  })

  it("can force light mode and clear stale storage", () => {
    expect(
      resolveThemeBootstrapState({
        preference: "light",
        prefersDark: true,
        storedTheme: "dark",
      })
    ).toStrictEqual({
      clearsStorage: true,
      isDark: false,
      theme: "light",
    })
  })

  it("can always follow system preference without stored overrides", () => {
    expect(
      resolveThemeBootstrapState({
        preference: "system",
        prefersDark: true,
        storedTheme: "light",
      })
    ).toStrictEqual({
      clearsStorage: true,
      isDark: true,
      theme: "system",
    })
  })
})

describe("getArdoThemeBootstrapScript", () => {
  it("embeds the configured preference and storage key", () => {
    const script = getArdoThemeBootstrapScript("light")

    expect(script).toContain('const configuredTheme = "light"')
    expect(script).toContain(ARDO_THEME_STORAGE_KEY)
    expect(script).toContain("localStorage.removeItem")
  })
})

describe("theme bootstrap on a page without a toggle", () => {
  const scheme = { dark: false, listeners: new Set<() => void>() }
  const root = document.documentElement
  const storageListeners: EventListener[] = []

  /** Run the inline head script as a page would, and keep its storage listeners to remove them. */
  function runBootstrap(preference?: "auto" | "light") {
    scheme.dark = false
    scheme.listeners.clear()
    root.className = ""
    vi.stubGlobal("matchMedia", () => ({
      addEventListener: (_type: string, listener: () => void) => scheme.listeners.add(listener),
      get matches() {
        return scheme.dark
      },
    }))
    const addEventListener = globalThis.addEventListener.bind(globalThis)
    vi.spyOn(globalThis, "addEventListener").mockImplementation(
      (type: string, listener: EventListenerOrEventListenerObject) => {
        if (typeof listener === "function") storageListeners.push(listener)
        addEventListener(type, listener)
      }
    )
    // eslint-disable-next-line typescript/no-implied-eval, no-new-func
    new Function(getArdoThemeBootstrapScript(preference))()
  }

  function changeSystemScheme(dark: boolean) {
    scheme.dark = dark
    for (const listener of scheme.listeners) listener()
  }

  afterEach(() => {
    for (const listener of storageListeners.splice(0)) {
      globalThis.removeEventListener("storage", listener)
    }
    vi.unstubAllGlobals()
    root.className = ""
    delete root.dataset.ardoTheme
    clearThemeMemory()
  })

  it("follows system color-scheme changes in system mode", () => {
    runBootstrap()
    expect(root.classList.contains("light")).toBe(true)

    changeSystemScheme(true)
    expect(root.classList.contains("dark")).toBe(true)
    expect(root.classList.contains("light")).toBe(false)
  })

  it("keeps a stored or configured theme when the system scheme changes", () => {
    localStorage.setItem(ARDO_THEME_STORAGE_KEY, "light")
    runBootstrap()
    changeSystemScheme(true)
    expect(root.classList.contains("light")).toBe(true)

    runBootstrap("light")
    changeSystemScheme(true)
    expect(root.classList.contains("light")).toBe(true)
  })

  it("retains the document theme when the bootstrap handles a system change with blocked storage", () => {
    runBootstrap()
    vi.spyOn(localStorage, "setItem").mockImplementation(() => {
      throw new DOMException("denied", "SecurityError")
    })
    storeThemeMode("light")
    changeSystemScheme(true)
    expect(root.classList.contains("light")).toBe(true)
  })

  it("follows a theme chosen in another tab", () => {
    runBootstrap()
    localStorage.setItem(ARDO_THEME_STORAGE_KEY, "dark")
    globalThis.dispatchEvent(new StorageEvent("storage", { key: ARDO_THEME_STORAGE_KEY }))
    expect(root.classList.contains("dark")).toBe(true)

    localStorage.clear()
    globalThis.dispatchEvent(new StorageEvent("storage", { key: null }))
    expect(root.classList.contains("light")).toBe(true)
  })
})

describe("getNextThemeMode", () => {
  it.each([
    ["light", "light", "dark"],
    ["dark", "light", "system"],
    ["dark", "dark", "light"],
    ["light", "dark", "system"],
  ] as const)("flips a visible %s scheme on a %s system to %s", (resolved, system, next) => {
    expect(getNextThemeMode(resolved, system)).toBe(next)
  })
})
