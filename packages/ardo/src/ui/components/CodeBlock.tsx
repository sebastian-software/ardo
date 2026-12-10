import {
  Children,
  type ComponentProps,
  isValidElement,
  type ReactNode,
  useId,
  useRef,
  useState,
} from "react"

import { useArdoLabels } from "../../runtime/hooks"
import { getNodeText } from "../text-content"
import { shikiContainerClassName } from "./code-block-classes"
import * as styles from "./CodeBlock.css"
import { ArdoCopyButton } from "./CopyButton"
import { handleTabListKeyDown, useHiddenUntilFound } from "./disclosure"

const EMPTY_HIGHLIGHT_LINES: number[] = []

/**
 * Strips leading/trailing blank lines and removes common leading whitespace
 * so that template literals in indented JSX render cleanly.
 */
function outdent(text: string): string {
  let start = 0
  while (start < text.length && text[start] === "\n") {
    start++
  }

  let end = text.length
  while (
    end > start &&
    (text[end - 1] === "\n" ||
      text[end - 1] === "\r" ||
      text[end - 1] === "\t" ||
      text[end - 1] === " ")
  ) {
    end--
  }

  const trimmed = text.slice(start, end)
  const lines = trimmed.split("\n")

  // Find minimum indentation (ignoring empty lines)
  let indent = Infinity
  for (const line of lines) {
    if (line.trim().length === 0) continue
    const match = /^(\s*)/.exec(line)
    if (match) indent = Math.min(indent, match[1].length)
  }

  if (indent === 0 || indent === Infinity) return trimmed
  return lines.map((line) => line.slice(indent)).join("\n")
}

export type ArdoCodeBlockProps = {
  /** The code to display (as prop or as children string) */
  code?: string
  /** Programming language for syntax highlighting */
  language?: string
  /** Optional title shown above the code */
  title?: string
  /** Label used by CodeGroup tabs */
  "data-label"?: string
  /** Show line numbers */
  lineNumbers?: boolean
  /**
   * Wrap long lines instead of scrolling sideways. Meant for prose, such as an
   * agent prompt. Defaults to `true` for the `prompt` language.
   */
  wrap?: boolean
  /** Line numbers to highlight */
  highlightLines?: number[]
  /** Code as children — supports template literals with auto-outdent */
  children?: React.ReactNode
  /** Native fence metadata used by the literal TSX prepass. */
  meta?: string
  /** Compatibility input for callers of the public HTML-returning highlightCode helper. */
  __html?: string
}

function CodeBlockContent({
  html,
  hasHtml,
  hasCustomChildren,
  language,
  lines,
  highlightLines,
  lineNumbers,
  children,
}: {
  html?: string
  hasHtml: boolean
  hasCustomChildren: boolean
  language: string
  lines: string[]
  highlightLines: number[]
  lineNumbers: boolean
  children?: React.ReactNode
}) {
  // Preserve the public HTML compatibility input. Native build output uses React children.
  if (hasHtml) return <div dangerouslySetInnerHTML={{ __html: html ?? "" }} />
  if (hasCustomChildren) return focusableCodeContent(children)
  return (
    <pre className={`language-${language}`} tabIndex={0}>
      <code>
        {lines.map((line, index) => {
          const lineNum = index + 1
          const cls = highlightLines.includes(lineNum)
            ? `${styles.codeLine} highlighted`
            : styles.codeLine
          return (
            <span key={`${lineNum}-${line}`} className={cls}>
              {lineNumbers && <span className={styles.lineNumber}>{lineNum}</span>}
              <span>{line}</span>
              {index < lines.length - 1 && "\n"}
            </span>
          )
        })}
      </code>
    </pre>
  )
}

/** Native highlighted output supplies its own pre; preserve its styles and content. */
function focusableCodeContent(children: ReactNode) {
  return Children.map(children, (child) => {
    if (!isValidElement<ComponentProps<"pre">>(child) || child.type !== "pre") return child
    return <pre {...child.props} key={child.key} tabIndex={child.props.tabIndex ?? 0} />
  })
}

/**
 * Syntax-highlighted code block with copy button.
 *
 * Pass the code as the `code` prop or as children. When children is a string,
 * leading and trailing blank lines and the common indentation are stripped.
 *
 * @example
 * ```tsx
 * <ArdoCodeBlock language="typescript">{`
 *   const x = 42
 * `}</ArdoCodeBlock>
 * ```
 */
export function ArdoCodeBlock({
  code: codeProp,
  language = "text",
  title,
  "data-label": dataLabel,
  lineNumbers = false,
  wrap = language === "prompt",
  highlightLines = EMPTY_HIGHLIGHT_LINES,
  children,
  __html,
}: ArdoCodeBlockProps) {
  // Native highlighted fences supply intrinsic React nodes instead of a code prop.
  const code =
    codeProp ?? (typeof children === "string" ? outdent(children) : getNodeText(children))
  const hasCustomChildren = children != null && typeof children !== "string"
  const hasHtml = (__html ?? "") !== ""
  const hasTitle = (title ?? "") !== ""
  const lines = code.split("\n")

  return (
    <div
      className={
        hasCustomChildren
          ? `ardo-code-block ${styles.codeBlock} ${shikiContainerClassName}`
          : `ardo-code-block ${styles.codeBlock}`
      }
      data-lang={language}
      data-label={dataLabel}
      data-wrap={wrap ? "" : undefined}
    >
      {hasTitle && <div className={`ardo-code-title ${styles.codeTitle}`}>{title}</div>}
      <div className={`ardo-code-wrapper ${styles.codeWrapper}`}>
        <CodeBlockContent
          html={__html}
          hasHtml={hasHtml}
          hasCustomChildren={hasCustomChildren}
          language={language}
          lines={lines}
          highlightLines={highlightLines}
          lineNumbers={lineNumbers}
        >
          {children}
        </CodeBlockContent>
        <ArdoCopyButton code={code} />
      </div>
    </div>
  )
}

export type ArdoCodeGroupProps = {
  /** CodeBlock components to display as tabs */
  children: React.ReactNode
  /** Comma-separated tab labels */
  labels?: string
}

/**
 * Tabbed group of code blocks.
 * Labels come from the `labels` prop or fall back to
 * data-label / title / language props on children.
 */
export function ArdoCodeGroup({ children, labels: labelsStr }: ArdoCodeGroupProps) {
  const groupId = useId()
  const codeGroupLabels = useArdoLabels().codeGroup
  const [selectedTab, setSelectedTab] = useState(0)
  const hasLabels = (labelsStr ?? "") !== ""

  // Filter to only valid React elements (skip whitespace text nodes).
  // Children.toArray keys each child by position; labels can repeat.
  const childArray = Children.toArray(children).filter((child) => isValidElement(child))
  const labelArray = hasLabels ? (labelsStr ?? "").split(",").map((label) => label.trim()) : []
  const tabs = childArray.map((child, index) => {
    if (index < labelArray.length) {
      const explicitLabel = labelArray[index]
      if (explicitLabel !== "") return explicitLabel
    }

    return (
      readStringProp(child.props, "data-label") ??
      readStringProp(child.props, "title") ??
      readStringProp(child.props, "language") ??
      codeGroupLabels.tab(index + 1)
    )
  })
  const activeTab = selectedTab < childArray.length ? selectedTab : 0
  const tabId = (index: number) => `${groupId}-tab-${index}`
  const panelId = (index: number) => `${groupId}-panel-${index}`

  return (
    <div className={styles.codeGroup}>
      <div className={styles.codeGroupTabs} role="tablist" onKeyDown={handleTabListKeyDown}>
        {tabs.map((tab, index) => (
          <button
            type="button"
            role="tab"
            key={childArray[index].key}
            id={tabId(index)}
            aria-controls={panelId(index)}
            aria-selected={index === activeTab}
            tabIndex={index === activeTab ? 0 : -1}
            className={[styles.codeGroupTab, index === activeTab && "active"]
              .filter(Boolean)
              .join(" ")}
            onClick={() => {
              setSelectedTab(index)
            }}
          >
            {tab}
          </button>
        ))}
      </div>
      <div className={styles.codeGroupPanels}>
        {childArray.map((child, index) => (
          <CodeGroupPanel
            key={child.key}
            id={panelId(index)}
            tabId={tabId(index)}
            active={index === activeTab}
            onReveal={() => {
              setSelectedTab(index)
            }}
          >
            {child}
          </CodeGroupPanel>
        ))}
      </div>
    </div>
  )
}

function CodeGroupPanel({
  id,
  tabId,
  active,
  onReveal,
  children,
}: {
  id: string
  tabId: string
  active: boolean
  onReveal: () => void
  children: ReactNode
}) {
  const panelRef = useRef<HTMLDivElement>(null)
  useHiddenUntilFound(panelRef, !active, onReveal)

  return (
    <div
      ref={panelRef}
      role="tabpanel"
      id={id}
      aria-labelledby={tabId}
      className={[styles.codeGroupPanel, active && "active"].filter(Boolean).join(" ")}
      hidden={!active}
    >
      {children}
    </div>
  )
}

function readStringProp(props: unknown, name: string): string | undefined {
  if (!isRecord(props)) {
    return undefined
  }

  const value = props[name]
  return typeof value === "string" && value !== "" ? value : undefined
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value != null && typeof value === "object"
}
