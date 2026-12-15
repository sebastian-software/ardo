import { describe, expect, it } from "vitest"

import type { SidebarItem } from "../config/types"

import { findCurrentSidebarItem, getPrevNextLinks, sidebarPathsMatch } from "./sidebar-utils"

const sidebar: SidebarItem[] = [
  {
    text: "Rust",
    items: [
      { text: "Start", to: "/rust/getting-started/" },
      { text: "Configuration", to: "/rust/configuration" },
      { text: "Pipelines", to: "/rust/pipelines/" },
    ],
  },
]

describe("documentation route matching", () => {
  it.each(["/rust/configuration", "/rust/configuration/"])(
    "keeps navigation available at %s",
    (path) => {
      expect(findCurrentSidebarItem(sidebar, path)?.text).toBe("Configuration")
      expect(getPrevNextLinks(sidebar, path)).toStrictEqual({
        prev: { text: "Start", to: "/rust/getting-started/" },
        next: { text: "Pipelines", to: "/rust/pipelines/" },
      })
    }
  )

  it("matches slash-terminated entries without matching sibling route prefixes", () => {
    expect(findCurrentSidebarItem(sidebar, "/rust/getting-started")?.text).toBe("Start")
    expect(sidebarPathsMatch("/guide/file", "/guide/files/")).toBe(false)
    expect(getPrevNextLinks(sidebar, "/rust/missing/")).toStrictEqual({})
  })

  it("lets page frontmatter hide, rename, or replace a neighbour", () => {
    const path = "/rust/configuration"
    expect(getPrevNextLinks(sidebar, path, { prev: false, next: "Build" })).toStrictEqual({
      next: { text: "Build", to: "/rust/pipelines/" },
    })
    expect(
      getPrevNextLinks(sidebar, "/rust/missing/", { next: { text: "Home", to: "/" } })
    ).toStrictEqual({ next: { text: "Home", to: "/" } })
    // A string names the sidebar neighbour; without one there is nothing to link.
    expect(getPrevNextLinks(sidebar, "/rust/getting-started/", { prev: "Back" })).toStrictEqual({
      next: { text: "Configuration", to: "/rust/configuration" },
    })
  })

  it("keeps the root route distinct from an absent link", () => {
    expect(sidebarPathsMatch("/", "/")).toBe(true)
    expect(sidebarPathsMatch(undefined, "/")).toBe(false)
    expect(sidebarPathsMatch("", "/")).toBe(false)
  })
})
