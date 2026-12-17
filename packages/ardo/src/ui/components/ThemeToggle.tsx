import { useArdoColorScheme } from "../../runtime/color-scheme"
import { useArdoLabels } from "../../runtime/hooks"

import { ChromeIcon } from "../chrome-icons"
import { getNextThemeMode, resolveThemeMode } from "../theme-mode"
import * as styles from "./ThemeToggle.css"

/** A button that switches between light and dark mode and remembers the choice. */
export function ArdoThemeToggle() {
  const labels = useArdoLabels().theme
  const { mode, resolved, canSetMode, setMode } = useArdoColorScheme()

  if (resolved === undefined) {
    return (
      <button type="button" className={styles.themeToggle} aria-label={labels.toggle}>
        <span className={styles.themeIcon}>
          <ChromeIcon name="light-theme" />
        </span>
      </button>
    )
  }

  const target = resolved === "dark" ? "light" : "dark"
  return (
    <button
      type="button"
      className={styles.themeToggle}
      onClick={() => setMode(getNextThemeMode(resolved, resolveThemeMode("system")))}
      disabled={!canSetMode}
      aria-label={canSetMode ? labels[target] : labels.fixed(mode)}
    >
      <span className={styles.themeIcon}>
        {mode === "light" && <ChromeIcon name="light-theme" />}
        {mode === "dark" && <ChromeIcon name="dark-theme" />}
        {mode === "system" && <ChromeIcon name="system-theme" />}
      </span>
    </button>
  )
}
