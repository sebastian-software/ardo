import { describe, expect, it } from "vitest"

import { validatePageFrontmatter } from "./page-metadata"

describe("validatePageFrontmatter banner", () => {
  it("accepts a string as plain banner text in the info variant", () => {
    const result = validatePageFrontmatter({ banner: "Version 7 is in beta." })

    expect(result.diagnostics).toStrictEqual([])
    expect(result.frontmatter).toStrictEqual({ banner: { content: "Version 7 is in beta." } })
  })

  it("normalizes an object and keeps only the documented keys", () => {
    const result = validatePageFrontmatter({
      banner: {
        content: "Maintenance tonight",
        dismissible: true,
        id: "maintenance",
        variant: "warning",
      },
    })

    expect(result.diagnostics).toStrictEqual([])
    expect(result.frontmatter).toStrictEqual({
      banner: {
        content: "Maintenance tonight",
        dismissible: true,
        id: "maintenance",
        variant: "warning",
      },
    })
  })

  it.each(["tip", "warning", "danger", "info", "note"])("accepts the %s variant", (variant) => {
    expect(
      validatePageFrontmatter({ banner: { content: "Notice", variant } }).diagnostics
    ).toStrictEqual([])
  })

  it.each([
    ["an empty string", "   ", "the banner text is empty"],
    ["a list", ["Notice"], "use a string or an object with a content key"],
    ["a number", 3, "use a string or an object with a content key"],
    ["a missing content key", { variant: "tip" }, "content must be a non-empty string"],
    [
      "an unknown variant",
      { content: "Notice", variant: "success" },
      "variant must be one of tip, warning, danger, info, or note",
    ],
    [
      "a misspelled key",
      { content: "Notice", dismisable: true },
      'unsupported key "dismisable". Allowed keys are content, variant, id, and dismissible',
    ],
    [
      "a non-boolean dismissible",
      { content: "Notice", dismissible: "yes" },
      "dismissible must be true or false",
    ],
    ["an empty id", { content: "Notice", id: " " }, "id must be a non-empty string"],
  ])("reports %s with a specific message", (_label, banner, message) => {
    const result = validatePageFrontmatter({ banner })

    expect(result.frontmatter).toStrictEqual({})
    expect(result.diagnostics).toStrictEqual([
      {
        field: "banner",
        kind: "invalid",
        expected: 'a non-empty string or an object with a non-empty "content" string',
        message: expect.stringContaining(message),
      },
    ])
  })

  it("requires an id when the banner is dismissible", () => {
    const result = validatePageFrontmatter({ banner: { content: "Notice", dismissible: true } })

    expect(result.frontmatter).toStrictEqual({})
    expect(result.diagnostics).toStrictEqual([
      expect.objectContaining({
        field: "banner",
        kind: "invalid",
        message: expect.stringContaining("dismissible needs an id"),
      }),
    ])
  })
})

describe("validatePageFrontmatter", () => {
  it("validates content width independently of shell width", () => {
    for (const contentWidth of ["reading", "page"] as const) {
      const result = validatePageFrontmatter({ contentWidth, fullWidth: false })
      expect(result.frontmatter).toStrictEqual({ contentWidth, fullWidth: false })
      expect(result.diagnostics).toStrictEqual([])
    }
    expect(validatePageFrontmatter({ contentWidth: "viewport" }).diagnostics).toContainEqual({
      field: "contentWidth",
      kind: "invalid",
      expected: '"reading" or "page"',
      message: 'contentWidth: expected "reading" or "page", got "viewport".',
    })
  })
  it("accepts boolean full-width exceptions and rejects other values", () => {
    expect(validatePageFrontmatter({ fullWidth: true }).frontmatter).toStrictEqual({
      fullWidth: true,
    })
    expect(validatePageFrontmatter({ fullWidth: false }).frontmatter).toStrictEqual({
      fullWidth: false,
    })
    expect(validatePageFrontmatter({ fullWidth: "true" }).diagnostics).toContainEqual({
      field: "fullWidth",
      kind: "invalid",
      expected: "a boolean",
      message: 'fullWidth: expected a boolean, got "true".',
    })
  })
  it("normalizes the documented page metadata contract", () => {
    const result = validatePageFrontmatter({
      description: "A page",
      features: [{ details: "Useful", title: "Feature" }],
      hero: { actions: [{ to: "/guide", text: "Read the guide", theme: "brand" }] },
      layout: "bare",
      next: { to: "/next", text: "Next" },
      order: 2,
      outline: [2, 4],
      redirectFrom: ["/old-guide"],
      sidebar: "leaf",
      title: "Guide",
      twitterCard: "summary_large_image",
    })

    expect(result.diagnostics).toStrictEqual([])
    expect(result.frontmatter).toStrictEqual({
      description: "A page",
      features: [{ details: "Useful", title: "Feature" }],
      hero: { actions: [{ to: "/guide", text: "Read the guide", theme: "brand" }] },
      layout: "bare",
      next: { to: "/next", text: "Next" },
      order: 2,
      outline: [2, 4],
      redirectFrom: ["/old-guide"],
      sidebar: "leaf",
      title: "Guide",
      twitterCard: "summary_large_image",
    })
  })

  it("accepts outline heading levels from 1 to 6 only", () => {
    for (const outline of [false, true, 2, [2, 4], [3, 3]])
      expect(validatePageFrontmatter({ outline }).frontmatter).toStrictEqual({ outline })
    for (const outline of [0, 7, 2.5, [4, 2], [2, 9], [2], "deep"])
      expect(validatePageFrontmatter({ outline }).diagnostics).toStrictEqual([
        expect.objectContaining({
          field: "outline",
          kind: "invalid",
          expected: expect.stringContaining("a heading level from 1 to 6"),
        }),
      ])
  })

  it("reports layouts that change nothing as invalid", () => {
    for (const layout of ["doc", "home", "page"]) {
      expect(validatePageFrontmatter({ layout }).diagnostics).toStrictEqual([
        {
          field: "layout",
          kind: "invalid",
          expected: '"bare" or "default"',
          message: `layout: expected "bare" or "default", got "${layout}".`,
        },
      ])
    }
  })

  it("reports invalid and unknown values without emitting untyped metadata", () => {
    const result = validatePageFrontmatter({
      order: "first",
      redirectFrom: ["/old", 2],
      title: "Guide",
      titlle: "Typo",
    })

    expect(result.frontmatter).toStrictEqual({ redirectFrom: ["/old"], title: "Guide" })
    expect(result.diagnostics).toStrictEqual([
      {
        field: "order",
        kind: "invalid",
        expected: "a number",
        message: 'order: expected a number, got "first".',
      },
      {
        field: "titlle",
        kind: "unknown",
        message: 'Unknown field "titlle". Did you mean "title"?',
      },
    ])
  })

  it("reports draft on a regular page, which only publication posts honor", () => {
    const result = validatePageFrontmatter({ draft: true, title: "Unfinished" })

    expect(result.frontmatter).toStrictEqual({ title: "Unfinished" })
    expect(result.diagnostics).toStrictEqual([
      {
        field: "draft",
        kind: "invalid",
        expected: "a publication post",
        message:
          "draft: expected a publication post, got true on a regular page. This page is published.",
      },
    ])
  })

  it("accepts draft on a generated publication post", () => {
    const result = validatePageFrontmatter({ draft: false, _ardoPost: {}, title: "Post" })

    expect(result.diagnostics).toStrictEqual([])
    expect(result.frontmatter).toMatchObject({ draft: false, title: "Post" })
  })

  it("normalizes a single redirect source to the redirect list contract", () => {
    expect(validatePageFrontmatter({ redirectFrom: "/old-guide" }).frontmatter).toStrictEqual({
      redirectFrom: ["/old-guide"],
    })
  })

  it("accepts the lint opt-out forms and reports other shapes as invalid", () => {
    expect(validatePageFrontmatter({ lint: false })).toStrictEqual({
      diagnostics: [],
      frontmatter: { lint: false },
    })
    expect(
      validatePageFrontmatter({ lint: { disable: ["missing-description"] } }).frontmatter
    ).toStrictEqual({ lint: { disable: ["missing-description"] } })
    for (const lint of [{ disable: ["missing-title"] }, { only: [] }, "off"]) {
      expect(validatePageFrontmatter({ lint }).diagnostics).toStrictEqual([
        expect.objectContaining({
          field: "lint",
          kind: "invalid",
          expected: expect.stringContaining('an object with a "disable" array of rule names'),
        }),
      ])
    }
  })
})

it("keeps external targets and diagnoses legacy or ambiguous frontmatter links", () => {
  const next = { text: "Next", href: "https://example.com" }
  expect(validatePageFrontmatter({ next }).frontmatter).toStrictEqual({ next })
  expect(validatePageFrontmatter({ next: { ...next, to: "/page" } }).diagnostics).toHaveLength(1)
  expect(
    validatePageFrontmatter({ next: { text: "Next", link: "/old" } }).diagnostics
  ).toHaveLength(1)
})
