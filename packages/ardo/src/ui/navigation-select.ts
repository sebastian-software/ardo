import type { ChangeEvent, KeyboardEvent } from "react"

import { useRef, useState } from "react"

export type NavigationSelectProps = {
  value: string
  onBlur: () => void
  onChange: (event: ChangeEvent<HTMLSelectElement>) => void
  onKeyDown: (event: KeyboardEvent<HTMLSelectElement>) => void
}

/**
 * Props for a `<select>` whose options lead to other pages. Several browsers fire `change` on
 * every arrow key in a closed select, so navigating on `change` would leave the page before a
 * keyboard reader reaches the option they want (WCAG 3.2.2). A change caused by a key press only
 * moves the selection; Enter or leaving the field commits it, and Escape restores the current
 * option. A pick from the open list, with the pointer or the keyboard, commits right away.
 */
export function useNavigationSelect(
  current: string,
  navigate: (value: string) => void
): NavigationSelectProps {
  const [pending, setPending] = useState<string>()
  const keyPressed = useRef(false)
  const value = pending ?? current

  function commit(target: string) {
    setPending(undefined)
    if (target !== current) navigate(target)
  }

  return {
    value,
    onBlur() {
      if (pending !== undefined) commit(pending)
    },
    onChange(event) {
      if (keyPressed.current) setPending(event.target.value)
      else commit(event.target.value)
    },
    onKeyDown(event) {
      if (event.key === "Enter") {
        if (pending === undefined) return
        event.preventDefault()
        commit(pending)
        return
      }
      if (event.key === "Escape" && pending !== undefined) {
        event.preventDefault()
        setPending(undefined)
        return
      }
      // A closed select changes its value while it handles the key, in the same task. Keys that
      // open the list instead leave the flag cleared by the time the reader picks an option.
      keyPressed.current = true
      setTimeout(() => {
        keyPressed.current = false
      }, 0)
    },
  }
}
