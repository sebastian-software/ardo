import type { TableHTMLAttributes } from "react"

import { tableScroll } from "../content.css"

/**
 * Markdown table in a scroll box, so wide tables scroll without breaking table layout.
 * Like code blocks, the box is a tab stop, so keyboard users can scroll a wide table too.
 */
export function ArdoContentTable(props: TableHTMLAttributes<HTMLTableElement>) {
  return (
    <div className={tableScroll} tabIndex={0}>
      <table {...props} />
    </div>
  )
}
