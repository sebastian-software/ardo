import { markdownHeading } from "./MarkdownHeading"
import { MarkdownListItem } from "./MarkdownListItem"
import { SmartLink } from "./SmartLink"

import { ArdoCodeBlock } from "../ui/components/CodeBlock"
import { ArdoContentTable } from "../ui/components/ContentTable"
import { ArdoMarkdownContent } from "../ui/PostContent"

/**
 * Ardo's overrides of the elements Markdown generates, which nearly every page uses. Code fences
 * render through `CodeBlock`, so it is here too. Images are the exception: a generated route
 * passes `img` with the built-ins only when its page has one.
 */
export const markdownElements = {
  // Wrapper for the entire MDX content - renders content + TOC via DocContent.
  // Generated route modules wrap this with ArdoPageDataProvider, which makes
  // frontmatter and the outline available throughout the page content.
  wrapper: ArdoMarkdownContent,

  // MDX element overrides — styled via tag selectors in content.css.ts
  a: SmartLink,
  h2: markdownHeading("h2"),
  h3: markdownHeading("h3"),
  h4: markdownHeading("h4"),
  li: MarkdownListItem,
  table: ArdoContentTable,

  // Code fences. Nearly every documentation page has one, so routes don't import it each.
  CodeBlock: ArdoCodeBlock,
}
