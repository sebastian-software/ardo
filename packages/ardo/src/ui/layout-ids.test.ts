import { describe, expect, it } from "vitest"

import { readNativeMarkdownMetadata } from "../markdown/native-metadata"
import { ARDO_APP_ELEMENT_ID } from "../runtime/routing"
import { ARDO_MAIN_ELEMENT_ID } from "./layout-ids"

describe("layout ids", () => {
  it("cannot be produced by a heading slug", () => {
    const titles = ["Main content", "Ardo main", "ardo_main", "Ardo app", "ARDO_APP", "Ardo-App"]
    const { headings } = readNativeMarkdownMetadata(
      titles.map((title) => `## ${title}`).join("\n\n"),
      "md"
    )

    const ids = headings.map((heading) => heading.id)
    expect(ids).toHaveLength(titles.length)
    expect(ids).not.toContain(ARDO_MAIN_ELEMENT_ID)
    expect(ids).not.toContain(ARDO_APP_ELEMENT_ID)
  })
})
