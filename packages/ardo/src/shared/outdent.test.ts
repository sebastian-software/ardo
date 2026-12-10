import { describe, expect, it } from "vitest"

import { outdent } from "./outdent"

describe("outdent", () => {
  it("drops whitespace-only first and last lines instead of rendering a blank line", () => {
    expect(outdent("   \n    const x = 1  \n  ")).toBe("const x = 1  ")
  })

  it("removes the indentation that all content lines share", () => {
    expect(outdent("\n    first\n      second\n    third\n")).toBe("first\n  second\nthird")
  })

  it("ignores blank inner lines when measuring the shared indentation", () => {
    expect(outdent("\n    first\n\n  \n    second\n")).toBe("first\n\n\nsecond")
    expect(outdent("\n    first\n        \n    second\n")).toBe("first\n    \nsecond")
  })

  it("keeps trailing whitespace on content lines", () => {
    expect(outdent("  a  \n  b\t")).toBe("a  \nb\t")
  })

  it("treats tabs as indentation", () => {
    expect(outdent("\t\tfirst\n\t\t\tsecond")).toBe("first\n\tsecond")
  })

  it("keeps text without shared indentation unchanged", () => {
    expect(outdent("first\n  second")).toBe("first\n  second")
  })

  it("returns an empty string for blank input", () => {
    expect(outdent("")).toBe("")
    expect(outdent(" \n\t\n  ")).toBe("")
  })
})
