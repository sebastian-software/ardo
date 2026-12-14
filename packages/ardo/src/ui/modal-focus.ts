import type { KeyboardEvent } from "react"

const focusableSelector = [
  "a[href]",
  "button",
  "input",
  "select",
  "textarea",
  "summary",
  '[contenteditable]:not([contenteditable="false"])',
  "[tabindex]",
].join(",")

function focusableElements(dialog: HTMLElement): HTMLElement[] {
  return [...dialog.querySelectorAll<HTMLElement>(focusableSelector)]
    .filter(
      (element) =>
        !(element.hasAttribute("tabindex") && element.tabIndex < 0) &&
        !element.matches(":disabled") &&
        element.closest('[inert], [hidden], [aria-hidden="true"]') == null
    )
    .sort((a, b) => tabOrder(a) - tabOrder(b))
}

function tabOrder(element: HTMLElement): number {
  return element.tabIndex > 0 ? element.tabIndex : Number.MAX_SAFE_INTEGER
}

const openDialogs = new Set<HTMLDialogElement>()
let previousOverflow = ""

/** Browser-managed inertness also keeps background content out of the accessibility tree. */
export function openModal(dialog: HTMLDialogElement): () => void {
  dialog.showModal()

  if (openDialogs.size === 0) {
    previousOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
  }
  openDialogs.add(dialog)
  cycleFocus(dialog, false, null)

  return () => {
    dialog.close()
    openDialogs.delete(dialog)
    if (openDialogs.size === 0) document.body.style.overflow = previousOverflow
  }
}

/** WebKit can skip links and buttons in native Tab order, even inside a modal. */
export function handleModalKeyDown(
  event: KeyboardEvent<HTMLDialogElement>,
  onClose: () => void
): void {
  if (event.defaultPrevented || event.nativeEvent.isComposing) return
  if (event.key === "Escape") {
    event.preventDefault()
    onClose()
  } else if (event.key === "Tab") {
    event.preventDefault()
    cycleFocus(event.currentTarget, event.shiftKey, document.activeElement)
  }
}

function cycleFocus(dialog: HTMLElement, reverse: boolean, active: Element | null): void {
  const elements = focusableElements(dialog)
  if (reverse) elements.reverse()
  const current = active instanceof HTMLElement ? elements.indexOf(active) : -1

  for (let offset = 1; offset <= elements.length; offset++) {
    const target = elements[(current + offset) % elements.length]
    target.focus()
    // The browser can reject focus on an element hidden by CSS.
    if (document.activeElement === target) return
  }
  dialog.focus()
}
