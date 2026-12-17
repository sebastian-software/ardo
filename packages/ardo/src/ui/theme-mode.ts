export type ArdoThemeMode = "dark" | "light" | "system"
export type ArdoThemePreference = "auto" | ArdoThemeMode

export const ARDO_THEME_STORAGE_KEY = "ardo-theme"

const ARDO_THEME_DATA_ATTRIBUTE = "ardoTheme"
const THEME_MEMORY_KEY = "ardo.theme.memory"
const THEME_MEMORY = Symbol.for(THEME_MEMORY_KEY)

const browserTheme: (typeof globalThis & { [THEME_MEMORY]?: ArdoThemeMode }) | undefined =
  typeof document === "undefined" ? undefined : globalThis

export function resolveThemeBootstrapState(params: {
  preference?: ArdoThemePreference
  prefersDark: boolean
  storedTheme?: null | string
}): { clearsStorage: boolean; isDark: boolean; theme: ArdoThemeMode } {
  const preference = params.preference ?? "auto"
  const stored = isThemeMode(params.storedTheme) ? params.storedTheme : "system"
  const theme = preference === "auto" ? stored : preference
  const isDark = theme === "dark" || (theme === "system" && params.prefersDark)

  return {
    clearsStorage: preference !== "auto",
    isDark,
    theme,
  }
}

/**
 * Inline head script that applies the theme before the first paint. It also keeps the page in
 * step with later system color-scheme changes and with a theme chosen in another tab, whether or
 * not the page renders `ArdoThemeToggle`.
 */
export function getArdoThemeBootstrapScript(preference: ArdoThemePreference = "auto"): string {
  return `(() => {
  try {
    const configuredTheme = ${JSON.stringify(preference)};
    const root = document.documentElement;
    root.dataset.ardoTheme = configuredTheme;
    const query = globalThis.matchMedia?.("(prefers-color-scheme: dark)");
    const memory = Symbol.for(${JSON.stringify(THEME_MEMORY_KEY)});
    const readTheme = () => {
      if (configuredTheme !== "auto") return configuredTheme;
      if (globalThis[memory] !== undefined) return globalThis[memory];
      try {
        const storedTheme = localStorage.getItem("${ARDO_THEME_STORAGE_KEY}");
        return storedTheme === "dark" || storedTheme === "light" || storedTheme === "system" ? storedTheme : "system";
      } catch {
        return "system";
      }
    };
    const apply = () => {
      const theme = readTheme();
      const isDark = theme === "dark" || (theme === "system" && query?.matches);
      root.classList.toggle("dark", isDark);
      root.classList.toggle("light", !isDark);
    };
    apply();
    query?.addEventListener("change", apply);
    addEventListener("storage", (event) => {
      if (event.key === null || event.key === "${ARDO_THEME_STORAGE_KEY}") {
        globalThis[memory] = undefined;
        apply();
      }
    });
    if (configuredTheme !== "auto") {
      localStorage.removeItem("${ARDO_THEME_STORAGE_KEY}");
    }
  } catch {
  }
})();`
}

export function getInitialThemeMode(): ArdoThemeMode {
  if (browserTheme == null) return "system"
  const configured = getConfiguredThemeMode()
  if (configured != null) return configured
  const remembered = browserTheme[THEME_MEMORY]
  if (remembered != null) return remembered
  try {
    const stored = localStorage.getItem(ARDO_THEME_STORAGE_KEY)
    return isThemeMode(stored) ? stored : "system"
  } catch {
    return "system"
  }
}

export function storeThemeMode(theme: ArdoThemeMode): void {
  if (browserTheme == null) return
  try {
    if (getConfiguredThemeMode() != null) {
      localStorage.removeItem(ARDO_THEME_STORAGE_KEY)
    } else {
      localStorage.setItem(ARDO_THEME_STORAGE_KEY, theme)
    }
    clearThemeMemory()
  } catch {
    // Keep the choice for this document when the browser blocks storage.
    browserTheme[THEME_MEMORY] = theme
  }
}

export function clearThemeMemory(): void {
  if (browserTheme != null) browserTheme[THEME_MEMORY] = undefined
}

export function resolveThemeMode(theme: ArdoThemeMode): "dark" | "light" {
  return theme === "dark" || (theme === "system" && getSystemThemeQuery()?.matches === true)
    ? "dark"
    : "light"
}

/**
 * The mode a click selects: always the opposite of the visible scheme. Choosing the scheme the
 * system already uses returns to following the system, so no click leaves the page unchanged.
 */
export function getNextThemeMode(
  resolved: "dark" | "light",
  system: "dark" | "light"
): ArdoThemeMode {
  const target = resolved === "dark" ? "light" : "dark"
  return target === system ? "system" : target
}

export function applyThemeMode(theme: ArdoThemeMode): void {
  const resolvedTheme = resolveThemeMode(getConfiguredThemeMode() ?? theme)
  const root = document.documentElement
  root.classList.toggle("dark", resolvedTheme === "dark")
  root.classList.toggle("light", resolvedTheme === "light")
}

export function subscribeSystemThemeChanges(listener: () => void): () => void {
  const query = getSystemThemeQuery()
  query?.addEventListener("change", listener)
  return () => query?.removeEventListener("change", listener)
}

function getSystemThemeQuery(): MediaQueryList | undefined {
  return globalThis.matchMedia?.("(prefers-color-scheme: dark)")
}

export function getConfiguredThemeMode(): ArdoThemeMode | undefined {
  if (browserTheme == null) return undefined
  const value = document.documentElement.dataset[ARDO_THEME_DATA_ATTRIBUTE]
  return isThemeMode(value) ? value : undefined
}

function isThemeMode(value: null | string | undefined): value is ArdoThemeMode {
  return value === "dark" || value === "light" || value === "system"
}
