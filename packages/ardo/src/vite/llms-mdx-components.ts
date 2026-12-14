import { outdent } from "../shared/outdent"
import {
  ARDO_PACKAGE_MANAGERS,
  getPackageManagerCommand,
} from "../ui/components/package-manager-commands"
import { codeBlock } from "../api/renderer-markdown"
import type { MdxElement } from "./llms-mdx-elements"

const callouts = new Map([
  ["Tip", "TIP"],
  ["Warning", "WARNING"],
  ["Danger", "CAUTION"],
  ["Info", "IMPORTANT"],
  ["Note", "NOTE"],
])

const wrappers = new Set([
  "",
  "AccordionGroup",
  "CardGroup",
  "ContentContainer",
  "Features",
  "FileTree",
  "Steps",
  "TabList",
  "TabPanels",
  "article",
  "aside",
  "div",
  "li",
  "main",
  "p",
  "section",
])

const projections = new Map<string, (element: MdxElement) => string | undefined>([
  [
    "Banner",
    (element) =>
      alert(element, callouts.get(capitalize(element.prop("variant") ?? "info")) ?? "IMPORTANT"),
  ],
  ["Card", card],
  ["FeatureCard", card],
  ["Accordion", (element) => titledBody(element, "title")],
  ["Badge", projectInlineCode],
  ["code", projectInlineCode],
  ["Icon", icon],
  ["Embed", (element) => linkedTitle(element.prop("title"), element.prop("src"))],
  ["Image", image],
  ["img", image],
  ["a", (element) => linkedTitle(element.body(), element.prop("href"))],
  ["CompareSlider", compareSlider],
  ["PackageManagers", packageManagers],
  ["CodeBlock", code],
  ["CodeGroup", codeGroup],
  ["Tabs", tabs],
  ["Tab", projectTab],
  ["TabPanel", projectTab],
  ["ol", (element) => list(element, true)],
  ["ul", (element) => list(element, false)],
])

/** Present Ardo's MDX components as documentation, retaining other components as JSX. */
export function projectMdxComponent(element: MdxElement): string | undefined {
  const name = element.name.replace(/^Ardo(?=[A-Z])/u, "")
  const callout = callouts.get(name)
  if (callout != null) return alert(element, callout)
  if (wrappers.has(name)) return element.body()
  return projections.get(name)?.(element)
}

function projectInlineCode(element: MdxElement): string {
  return inlineCode(element.body() || element.literalChild() || "")
}

function projectTab(element: MdxElement): string {
  return titledBody(element, "value") ?? element.body()
}

function alert(element: MdxElement, kind: string): string | undefined {
  const title = element.prop("title")
  if (title == null && element.hasProp("title")) return undefined
  const lines = [`[!${kind}]`, ...(title == null ? [] : [bold(title)]), element.body()]
    .filter((line) => line !== "")
    .join("\n")
  return lines
    .split("\n")
    .map((line) => (line === "" ? ">" : `> ${line}`))
    .join("\n")
}

function card(element: MdxElement): string | undefined {
  const title = element.prop("title")
  const href = element.prop("href") ?? element.prop("link")
  if (title == null || (href == null && (element.hasProp("href") || element.hasProp("link"))))
    return undefined
  const label = linkedTitle(title, href) ?? bold(title)
  const linkText = element.prop("linkText")
  const body = [element.body(), linkedTitle(linkText, href) ?? ""].filter(Boolean).join("\n\n")
  return body === "" ? label : `${label}: ${body}`
}

function titledBody(element: MdxElement, key: string): string | undefined {
  const title = element.prop(key)
  if (title == null) return undefined
  return section(title, element.body())
}

function section(title: string, body: string): string {
  return [bold(title), body].filter(Boolean).join("\n\n")
}

function packageManagers(element: MdxElement): string | undefined {
  const pkg = element.prop("pkg")
  const args = element.prop("args")
  const type = element.prop("type")
  const dev = element.rawProp("dev")
  if (
    pkg == null ||
    (args == null && element.hasProp("args")) ||
    (type == null && element.hasProp("type")) ||
    (dev != null && !/^(?:|\{\s*(?:true|false)\s*\})$/u.test(dev))
  )
    return undefined
  const options = {
    pkg,
    args: args ?? undefined,
    dev: element.booleanProp("dev"),
    type: type === "exec" ? ("exec" as const) : ("add" as const),
  }
  const commands = ARDO_PACKAGE_MANAGERS.map((manager) =>
    getPackageManagerCommand(manager, options)
  ).filter(Boolean)
  return commands.length === 0 ? "" : codeBlock(commands.join("\n"), "bash")
}

function code(element: MdxElement, label?: string): string | undefined {
  const prop = element.prop("code")
  const child = element.literalChild()
  if (
    prop == null &&
    (element.hasProp("code") || (child == null && element.rawBody.trim().startsWith("{")))
  )
    return undefined
  const source = prop ?? outdent(child ?? element.rawBody)
  const language = element.prop("language") ?? "text"
  const title = element.prop("title")
  const labels = [
    ...new Set([label, element.prop("data-label"), title].filter((value) => value != null)),
  ]
  const fence = codeBlock(source, /^[\w+.#-]+$/u.test(language) ? language : "text")
  return [labels.map((item) => bold(item)).join(" · "), fence].filter(Boolean).join("\n\n")
}

function codeGroup(element: MdxElement): string {
  const labels =
    element
      .prop("labels")
      ?.split(",")
      .map((label) => label.trim()) ?? []
  const blocks = element.children()
  if (
    labels.length > 0 &&
    blocks.length > 0 &&
    blocks.every(({ name }) => /^(?:Ardo)?CodeBlock$/u.test(name))
  ) {
    const rendered = blocks.map((block, index) => code(block, labels[index]))
    if (rendered.every((block) => block != null)) return rendered.join("\n\n")
  }
  return element.body()
}

function list(element: MdxElement, ordered: boolean): string {
  const items = element.children().filter((child) => child.name === "li")
  if (items.length === 0) return element.body()
  const start = Number(element.prop("start") ?? 1)
  return items
    .map((item, index) => {
      const body = item.body()
      const marker = ordered ? `${(Number.isInteger(start) ? start : 1) + index}. ` : "- "
      const [first, ...rest] = body.split("\n")
      return [
        marker + first,
        ...rest.map((line) => (line === "" ? "" : " ".repeat(marker.length) + line)),
      ].join("\n")
    })
    .join("\n")
}

function tabs(element: MdxElement): string {
  const parts = element
    .children()
    .flatMap((child) =>
      /^(?:Ardo)?Tab(?:List|Panels)$/u.test(child.name) ? child.children() : [child]
    )
  const labels = parts.filter((child) => /^(?:Ardo)?Tab$/u.test(child.name))
  const panels = parts.filter((child) => /^(?:Ardo)?TabPanel$/u.test(child.name))
  return panels.length === 0
    ? element.body()
    : panels
        .map((panel, index) => {
          const value = panel.prop("value")
          const tab =
            value == null ? labels[index] : labels.find((label) => label.prop("value") === value)
          return section(tab?.body() || value || `Tab ${index + 1}`, panel.body())
        })
        .join("\n\n")
}

function icon(element: MdxElement): string | undefined {
  const label = element.prop("aria-label") ?? element.prop("name")
  return label == null ? undefined : inlineCode(label)
}

function image(element: MdxElement): string | undefined {
  const src = element.prop("src")
  if (src == null) return undefined
  const alt = element.prop("alt") ?? ""
  return `![${escapeInlineText(alt)}](<${linkDestination(src)}>)`
}

function compareSlider(element: MdxElement): string | undefined {
  const first = element.rawProp("first")
  const second = element.rawProp("second")
  if (first == null || second == null) return undefined
  const views = [
    section(element.prop("firstLabel") ?? "Before", first),
    section(element.prop("secondLabel") ?? "After", second),
  ].join("\n\n")
  return section(element.prop("label") ?? "Compare", views)
}

function linkedTitle(title: string | null, href: string | null): string | undefined {
  return title == null || href == null
    ? undefined
    : `[${escapeInlineText(title)}](<${linkDestination(href)}>)`
}

function linkDestination(href: string): string {
  return href.replaceAll("<", "%3C").replaceAll(">", "%3E").replaceAll(/\r?\n/gu, "")
}

function escapeInlineText(text: string): string {
  return text
    .replaceAll(/[\\*_`[\]<>]/gu, "\\$&")
    .replaceAll(/\s+/gu, " ")
    .trim()
}

function bold(text: string): string {
  return `**${escapeInlineText(text)}**`
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

function inlineCode(text: string): string {
  if (text === "") return ""
  const fence = "`".repeat(
    Math.max(0, ...[...text.matchAll(/`+/gu)].map((match) => match[0].length)) + 1
  )
  const padding = /^[ `]|[ `]$/u.test(text) ? " " : ""
  return `${fence}${padding}${text}${padding}${fence}`
}
