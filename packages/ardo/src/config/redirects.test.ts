import { describe, expect, it } from "vitest"

import type { ArdoConfig } from "./types"

import { resolveConfig } from "./index"
import { validateRedirectsConfig } from "./redirects"

function validate(redirects: unknown): string[] {
  const errors: string[] = []
  validateRedirectsConfig({ title: "Docs", redirects } as ArdoConfig, errors)
  return errors
}

describe("redirects config", () => {
  it("accepts site paths and absolute URLs as targets", () => {
    expect(
      validate([
        { from: "/old-guide", to: "/guide/getting-started" },
        { from: "/chat", to: "https://discord.example.com/invite?ref=docs#top" },
      ])
    ).toStrictEqual([])
  })

  it("rejects a value that is not a list", () => {
    expect(validate({ from: "/a", to: "/b" })).toStrictEqual([
      "redirects must be an array of { from, to } entries.",
    ])
  })

  it.each([
    [{ from: "old", to: "/new" }, "redirects[0].from"],
    [{ from: "/old?x=1", to: "/new" }, "redirects[0].from"],
    [{ from: "/old#part", to: "/new" }, "redirects[0].from"],
    [{ from: "//evil.example/old", to: "/new" }, "redirects[0].from"],
    [{ from: "/old", to: "new" }, "redirects[0].to"],
    [{ from: "/old", to: "ftp://files.example.com/new" }, "redirects[0].to"],
    [{ from: "/old" }, "redirects[0].to"],
    [null, "redirects[0].from"],
  ])("rejects %j", (redirect, field) => {
    expect(validate([redirect]).join("\n")).toContain(field)
  })

  it("reports redirect problems with the other config errors", () => {
    expect(() =>
      resolveConfig({ title: "Docs", redirects: [{ from: "old", to: "/new" }] }, "/project")
    ).toThrow('[ardo] Invalid config:\n- redirects[0].from must be a path starting with "/"')
  })
})
