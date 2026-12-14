import { isValidElement, type ReactNode } from "react"

const warned = new Set<string>()

/**
 * The fix both warnings suggest. `ArdoRoot` reads prev/next links and breadcrumbs from the
 * `ArdoSidebar` element itself, so the element must reach it unwrapped.
 */
const SIDEBAR_FIX =
  "Pass an <ArdoSidebar> element itself, for example from a function that returns it: " +
  "sidebar={docsSidebar()} rather than sidebar={<DocsSidebar />}."

/** Dev only: warn when the sidebar `ArdoRoot` received is not an `ArdoSidebar` element. */
export function warnForeignSidebar(sidebar: ReactNode): void {
  if (import.meta.env?.DEV !== true) return
  const name = elementName(sidebar)
  warnOnce(
    `[Ardo] ArdoRoot's sidebar is ${name == null ? "not an element" : `<${name}>`}, not <ArdoSidebar>. ` +
      `It renders, but the page's prev/next links and breadcrumbs stay empty. ${SIDEBAR_FIX}`
  )
}

/**
 * Dev only: warn when an `ArdoRoot` child is a component named like a sidebar. `ArdoRoot` only
 * recognizes `ArdoSidebar`, so any other child replaces the page content.
 */
export function warnSidebarLikeChild(child: ReactNode): void {
  if (import.meta.env?.DEV !== true || !isValidElement(child) || typeof child.type === "string") {
    return
  }
  const name = elementName(child)
  if (name == null || !/sidebar/iu.test(name)) return
  warnOnce(
    `[Ardo] <${name}> is a child of ArdoRoot, which only recognizes <ArdoSidebar> as the sidebar. ` +
      `It renders in place of the page, next to a generated sidebar, and the page's ` +
      `prev/next links and breadcrumbs stay empty. ${SIDEBAR_FIX}`
  )
}

/** Called in development when an empty sidebar has no root to supply its sections. */
export function warnEmptySidebar(): void {
  warnOnce(
    "[Ardo] <ArdoSidebar /> is empty outside <ArdoRoot>. To generate the sidebar and page " +
      "navigation, pass it to <ArdoRoot> as its sidebar slot. For a standalone sidebar, supply links as children."
  )
}

function warnOnce(message: string): void {
  if (warned.has(message)) return
  warned.add(message)
  console.warn(message)
}

/** The name React DevTools shows for an element's component, when it has one. */
function elementName(node: ReactNode): string | undefined {
  if (!isValidElement(node)) return undefined
  const type: unknown = node.type
  if (typeof type === "string") return type
  if (typeof type !== "function" && (typeof type !== "object" || type == null)) return undefined
  const component = type as {
    displayName?: unknown
    name?: unknown
    render?: { name?: unknown }
    type?: { name?: unknown }
  }
  const name =
    component.displayName ?? component.name ?? component.render?.name ?? component.type?.name
  return typeof name === "string" && name !== "" ? name : undefined
}
