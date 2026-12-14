import { useMemo, useSyncExternalStore } from "react"

const prefix = "ardo-tab:"
const changes = new EventTarget()
const temporarySelections = new Map<string, string>()

function readSelection(key: string): string | undefined {
  const temporary = temporarySelections.get(key)
  if (temporary != null) return temporary
  try {
    return globalThis.localStorage.getItem(key) ?? undefined
  } catch {
    return undefined
  }
}

function writeSelection(key: string, value: string): void {
  try {
    globalThis.localStorage.setItem(key, value)
    temporarySelections.delete(key)
  } catch {
    temporarySelections.set(key, value)
  }
  changes.dispatchEvent(new Event(key))
}

function subscribeSelection(key: string, notify: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === key || event.key == null) notify()
  }
  changes.addEventListener(key, notify)
  globalThis.addEventListener("storage", onStorage)
  return () => {
    changes.removeEventListener(key, notify)
    globalThis.removeEventListener("storage", onStorage)
  }
}

function serverSelection(): null {
  return null
}

function noop(): void {
  // Unsynchronized tabs have no external state.
}

const disabledGroup = {
  getSnapshot: serverSelection,
  subscribe: () => noop,
  select(_value: string) {
    // The local tab set handles the selection.
  },
}

/** Use the authored default on the server and during hydration, then apply local preferences. */
export function useTabSync(syncKey: string | undefined) {
  const group = useMemo(() => {
    if (!syncKey) return disabledGroup
    const key = prefix + syncKey
    return {
      getSnapshot: () => readSelection(key),
      subscribe: (notify: () => void) => subscribeSelection(key, notify),
      select: (value: string) => writeSelection(key, value),
    }
  }, [syncKey])
  const selection = useSyncExternalStore<string | null | undefined>(
    group.subscribe,
    group.getSnapshot,
    serverSelection
  )
  return { selection: selection ?? undefined, select: group.select }
}
