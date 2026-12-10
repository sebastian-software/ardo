import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { tableScroll } from "../content.css"
import { ArdoContentTable } from "./ContentTable"

describe("ArdoContentTable", () => {
  it("makes the scroll box reachable by keyboard", () => {
    const view = renderToStaticMarkup(
      <ArdoContentTable>
        <tbody>
          <tr>
            <td>Cell</td>
          </tr>
        </tbody>
      </ArdoContentTable>
    )

    expect(view).toBe(
      `<div class="${tableScroll}" tabindex="0"><table><tbody><tr><td>Cell</td></tr></tbody></table></div>`
    )
  })
})
