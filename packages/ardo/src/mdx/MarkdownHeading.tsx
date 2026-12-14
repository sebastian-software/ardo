import { type ComponentProps, useId } from "react"

import { useArdoLabels } from "../runtime/hooks"
import { ChromeIcon } from "../ui/chrome-icons"
import { defaultSectionLink } from "../ui/labels"
import { getNodeText } from "../ui/text-content"
import { headingAnchor } from "./markdown-heading.css"

export function markdownHeading(Tag: "h2" | "h3" | "h4") {
  return function MarkdownHeading({ children, id, ...props }: ComponentProps<"h2">) {
    const labels = useArdoLabels()
    const textId = useId()
    if (id == null || id === "")
      return (
        <Tag {...props} id={id}>
          {children}
        </Tag>
      )

    const title =
      props["aria-label"] ?? (getNodeText(children).replaceAll(/\s+/gu, " ").trim() || id)
    return (
      <Tag
        {...props}
        id={id}
        aria-labelledby={
          props["aria-labelledby"] ?? (props["aria-label"] == null ? textId : undefined)
        }
      >
        <span id={textId}>{children}</span>
        <a
          href={`#${encodeURIComponent(id)}`}
          className={`ardo-heading-anchor ${headingAnchor}`}
          aria-label={(labels.page.sectionLink ?? defaultSectionLink)(title)}
        >
          <ChromeIcon name="heading-link" />
        </a>
      </Tag>
    )
  }
}
