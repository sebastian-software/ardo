// @vitest-environment jsdom

import type { KeyboardEvent } from "react"

import { describe, expect, it, vi } from "vitest"

import { handleModalKeyDown, openModal } from "./modal-focus"

function setupDialog(): HTMLDialogElement {
  document.body.innerHTML = `
    <button id="page">Page behind</button>
    <dialog tabindex="-1">
      <button id="first">Close</button>
      <button disabled>Disabled</button>
      <div inert><button>Inert</button></div>
      <div hidden><button>Hidden</button></div>
      <div aria-hidden="true"><button>Hidden from assistive technology</button></div>
      <a href="/skip" tabindex="-1">Skipped</a>
      <a id="link" href="/next">Next</a>
      <button id="last">Appearance</button>
    </dialog>`
  const dialog = document.querySelector("dialog")
  if (dialog == null) throw new Error("Missing dialog")
  return dialog
}

function pressTab(dialog: HTMLDialogElement, shiftKey = false) {
  const preventDefault = vi.fn()
  const event = {
    key: "Tab",
    shiftKey,
    preventDefault,
    currentTarget: dialog,
    nativeEvent: {},
  } as unknown as KeyboardEvent<HTMLDialogElement>
  handleModalKeyDown(event, vi.fn())
  expect(preventDefault).toHaveBeenCalledOnce()
  return document.activeElement?.id
}

describe("modal keyboard focus", () => {
  it("cycles through the available controls in both directions", () => {
    const dialog = setupDialog()
    const close = openModal(dialog)
    try {
      expect(document.activeElement?.id).toBe("first")
      expect(pressTab(dialog)).toBe("link")
      expect(pressTab(dialog)).toBe("last")
      expect(pressTab(dialog)).toBe("first")
      expect(pressTab(dialog, true)).toBe("last")
      expect(pressTab(dialog, true)).toBe("link")
    } finally {
      close()
    }
  })

  it("moves focus into the dialog from the container or from outside", () => {
    const dialog = setupDialog()
    const close = openModal(dialog)
    try {
      dialog.focus()
      expect(pressTab(dialog)).toBe("first")
      document.querySelector<HTMLElement>("#page")?.focus()
      expect(pressTab(dialog, true)).toBe("last")
    } finally {
      close()
    }
  })

  it("keeps the body locked until all dialogs close", () => {
    const dialog = setupDialog()
    const next = document.createElement("dialog")
    document.body.append(next)
    document.body.style.overflow = "clip"
    const closeFirst = openModal(dialog)
    const closeNext = openModal(next)
    try {
      closeFirst()
      expect(document.body.style.overflow).toBe("hidden")
      closeNext()
      expect(document.body.style.overflow).toBe("clip")
    } finally {
      document.body.removeAttribute("style")
    }
  })
})
