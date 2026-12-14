import { useMemo, useSyncExternalStore } from "react"

import {
  applyThemeMode,
  ARDO_THEME_STORAGE_KEY,
  type ArdoThemeMode,
  clearThemeMemory,
  getConfiguredThemeMode,
  getInitialThemeMode,
  resolveThemeMode,
  storeThemeMode,
  subscribeSystemThemeChanges,
} from "../ui/theme-mode"

export type ArdoColorScheme = {
  mode: ArdoThemeMode
  /** The browser's active scheme. Undefined on the server and during initial hydration. */
  resolved: "dark" | "light" | undefined
  /** Whether the root layout allows the reader to choose a mode. */
  canSetMode: boolean
  setMode: (mode: ArdoThemeMode) => void
}

type ThemeSnapshot = Omit<ArdoColorScheme, "setMode">

const listeners = new Set<() => void>()
const serverSnapshot: ThemeSnapshot = { mode: "system", resolved: undefined, canSetMode: true }
let snapshot = serverSnapshot
let stopSystemSubscription: (() => void) | undefined

/** Read or change the reader's color scheme, shared with the built-in theme toggle. */
export function useArdoColorScheme(): ArdoColorScheme {
  const state = useSyncExternalStore(subscribe, getSnapshot, () => serverSnapshot)
  return useMemo(() => ({ ...state, setMode }), [state])
}

function getSnapshot(): ThemeSnapshot {
  const mode = getInitialThemeMode()
  const resolved = resolveThemeMode(mode)
  const canSetMode = getConfiguredThemeMode() == null
  if (
    snapshot.mode !== mode ||
    snapshot.resolved !== resolved ||
    snapshot.canSetMode !== canSetMode
  ) {
    snapshot = { mode, resolved, canSetMode }
  }
  return snapshot
}

function setMode(mode: ArdoThemeMode): void {
  if (typeof document === "undefined" || getConfiguredThemeMode() != null) return
  storeThemeMode(mode)
  updateTheme()
}

function updateTheme(): void {
  applyThemeMode(getInitialThemeMode())
  for (const listener of listeners) listener()
}

function handleStorage(event: StorageEvent): void {
  if (event.key !== ARDO_THEME_STORAGE_KEY && event.key !== null) return
  clearThemeMemory()
  updateTheme()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  if (listeners.size === 1) {
    stopSystemSubscription = subscribeSystemThemeChanges(updateTheme)
    globalThis.addEventListener("storage", handleStorage)
    updateTheme()
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size > 0) return
    stopSystemSubscription?.()
    globalThis.removeEventListener("storage", handleStorage)
  }
}
