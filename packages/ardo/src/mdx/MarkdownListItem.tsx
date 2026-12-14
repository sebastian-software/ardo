import {
  Children,
  type ComponentProps,
  isValidElement,
  type ReactElement,
  type ReactNode,
  useId,
} from "react"

import { taskLabel } from "../ui/content.css"

export function MarkdownListItem({ children, ...props }: ComponentProps<"li">) {
  const [checkbox, ...content] = Children.toArray(children)

  // Ferromark emits a disabled checkbox as the first child of a Markdown task item.
  if (
    !isValidElement<ComponentProps<"input">>(checkbox) ||
    checkbox.props.type !== "checkbox" ||
    checkbox.props.disabled !== true ||
    typeof checkbox.props.checked !== "boolean" ||
    checkbox.props["aria-label"] != null ||
    checkbox.props["aria-labelledby"] != null
  ) {
    return <li {...props}>{children}</li>
  }

  return (
    <li {...props}>
      <TaskListContent checkbox={checkbox} content={content} />
    </li>
  )
}

type TaskListContentProps = {
  checkbox: ReactElement<ComponentProps<"input">>
  content: ReactNode[]
}

function TaskListContent({ checkbox, content }: TaskListContentProps) {
  const labelId = useId()
  const Checkbox = checkbox.type
  const nestedList = content.findIndex(
    (child) => isValidElement(child) && (child.type === "ul" || child.type === "ol")
  )
  const labelEnd = nestedList === -1 ? content.length : nestedList
  const label = content.slice(0, labelEnd)
  const rest = content.slice(labelEnd)
  const hasLabel = label.some((child) => typeof child !== "string" || child.trim() !== "")

  return (
    <>
      <Checkbox
        {...checkbox.props}
        aria-labelledby={hasLabel ? labelId : undefined}
        aria-hidden={hasLabel ? undefined : true}
      />
      <div id={labelId} className={taskLabel}>
        {label}
      </div>
      {rest}
    </>
  )
}
