export type ArdoThemeMode = "dark" | "light" | "system"
export type ArdoThemePreference = "auto" | ArdoThemeMode

export const ARDO_THEME_STORAGE_KEY = "ardo-theme"

const ARDO_THEME_DATA_ATTRIBUTE = "ardoTheme"

export const ARDO_THEME_BOOTSTRAP_SCRIPT = getArdoThemeBootstrapScript()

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
    const query = matchMedia("(prefers-color-scheme: dark)");
    const readTheme = () => {
      if (configuredTheme !== "auto") return configuredTheme;
      try {
        const storedTheme = localStorage.getItem("${ARDO_THEME_STORAGE_KEY}");
        return storedTheme === "dark" || storedTheme === "light" || storedTheme === "system" ? storedTheme : "system";
      } catch {
        return "system";
      }
    };
    const apply = () => {
      const theme = readTheme();
      const isDark = theme === "dark" || (theme === "system" && query.matches);
      root.classList.toggle("dark", isDark);
      root.classList.toggle("light", !isDark);
    };
    apply();
    query.addEventListener("change", apply);
    addEventListener("storage", (event) => {
      if (event.key === null || event.key === "${ARDO_THEME_STORAGE_KEY}") apply();
    });
    if (configuredTheme !== "auto") {
      localStorage.removeItem("${ARDO_THEME_STORAGE_KEY}");
    }
  } catch {
  }
})();`
}

const isBrowser = typeof document !== "undefined"

export function getInitialThemeMode(): ArdoThemeMode {
  const configured = getConfiguredThemeMode()
  if (configured != null) return configured
  if (!isBrowser) return "system"
  try {
    const stored = localStorage.getItem(ARDO_THEME_STORAGE_KEY)
    return isThemeMode(stored) ? stored : "system"
  } catch {
    return "system"
  }
}

export function storeThemeMode(theme: ArdoThemeMode): void {
  try {
    if (getConfiguredThemeMode() != null) {
      localStorage.removeItem(ARDO_THEME_STORAGE_KEY)
      return
    }

    localStorage.setItem(ARDO_THEME_STORAGE_KEY, theme)
  } catch {
    // Storage is blocked; the theme still applies for this page view.
  }
}

export function applyThemeMode(theme: ArdoThemeMode): void {
  const configured = getConfiguredThemeMode()
  const resolvedTheme = configured ?? theme
  const root = document.documentElement
  const isDark =
    resolvedTheme === "dark" || (resolvedTheme === "system" && getSystemThemeQuery().matches)

  root.classList.toggle("dark", isDark)
  root.classList.toggle("light", !isDark)
}

/**
 * Reapply `theme` after a system color-scheme change. The head script already follows the stored
 * choice; this keeps a toggle's choice when storage is blocked and the page only knows it in
 * memory. It runs after the head script's listener, so the toggle's choice wins.
 */
export function subscribeSystemThemeChanges(theme: ArdoThemeMode): () => void {
  const query = getSystemThemeQuery()
  const handleChange = () => {
    applyThemeMode(theme)
  }
  query.addEventListener("change", handleChange)
  return () => {
    query.removeEventListener("change", handleChange)
  }
}

function getSystemThemeQuery(): MediaQueryList {
  return globalThis.matchMedia("(prefers-color-scheme: dark)")
}

export function getConfiguredThemeMode(): ArdoThemeMode | undefined {
  if (!isBrowser) return undefined
  const value = document.documentElement.dataset[ARDO_THEME_DATA_ATTRIBUTE]
  return isThemeMode(value) ? value : undefined
}

function isThemeMode(value: null | string | undefined): value is ArdoThemeMode {
  return value === "dark" || value === "light" || value === "system"
}
