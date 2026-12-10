import { isFileLinkPath, NOT_SPECULATED_LINKS } from "./navigation"

const NAVIGATION_LINKS = [
  ".ardo-header .ardo-nav a[href]",
  ".ardo-sidebar-nav a[href]",
  ".ardo-sidebar-tabs a[href]",
  ".ardo-mobile-panel .ardo-nav a[href]",
].join(", ")

const BATCH_SIZE = 2
const BATCH_INTERVAL_MS = 750
const RETAINED_BATCHES = 20

/** Let the browser fetch nearby navigation targets without competing with initial page assets. */
export function prefetchVisibleNavigation(deploymentBase: string): void {
  const visible = new Set<HTMLAnchorElement>()
  const prefetched = new Set<string>()
  const batches: Array<{ rules: HTMLScriptElement; urls: string[] }> = []
  let timer: ReturnType<typeof globalThis.setTimeout> | undefined

  function schedule(): void {
    if (timer != null || visible.size === 0 || document.visibilityState !== "visible") return
    timer = globalThis.setTimeout(prefetchBatch, BATCH_INTERVAL_MS)
  }

  function prefetchBatch(): void {
    timer = undefined
    if (document.visibilityState !== "visible") return
    const urls: string[] = []
    for (const link of visible) {
      visible.delete(link)
      const target = navigationTarget(link, deploymentBase)
      if (target == null || prefetched.has(target)) continue
      prefetched.add(target)
      urls.push(target)
      if (urls.length === BATCH_SIZE) break
    }
    if (urls.length > 0) addRules(urls)
    schedule()
  }

  function addRules(urls: string[]): void {
    const rules = document.createElement("script")
    rules.type = "speculationrules"
    rules.textContent = JSON.stringify({ prefetch: [{ urls, eagerness: "immediate" }] })
    if (batches.length === RETAINED_BATCHES) {
      const oldest = batches.shift()
      oldest?.rules.remove()
      for (const url of oldest?.urls ?? []) prefetched.delete(url)
    }
    document.head.append(rules)
    batches.push({ rules, urls })
  }

  const links = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        if (!(target instanceof HTMLAnchorElement)) continue
        if (isIntersecting) visible.add(target)
        else visible.delete(target)
      }
      schedule()
    },
    // Include links just below the fold, including inside the scrollable sidebar.
    { scrollMargin: "0px 0px 96px 0px" }
  )
  for (const link of document.querySelectorAll(NAVIGATION_LINKS)) links.observe(link)

  // The mobile menu and its links are mounted only when it opens.
  const menu = new MutationObserver((mutations) => {
    for (const { addedNodes, removedNodes } of mutations) {
      for (const node of addedNodes) {
        if (!(node instanceof Element)) continue
        if (node.matches(NAVIGATION_LINKS)) links.observe(node)
        for (const link of node.querySelectorAll(NAVIGATION_LINKS)) links.observe(link)
      }
      for (const node of removedNodes) {
        if (!(node instanceof Element) || node.isConnected) continue
        const unobserve = (link: HTMLAnchorElement) => {
          links.unobserve(link)
          visible.delete(link)
        }
        if (node instanceof HTMLAnchorElement) unobserve(node)
        for (const link of node.querySelectorAll("a")) unobserve(link)
      }
    }
  })
  menu.observe(document.body, { childList: true, subtree: true })
  document.addEventListener("visibilitychange", schedule)
}

function navigationTarget(link: HTMLAnchorElement, deploymentBase: string): string | undefined {
  if (!link.isConnected || link.matches(NOT_SPECULATED_LINKS)) return
  if (
    link.origin !== location.origin ||
    link.pathname === location.pathname ||
    !link.pathname.startsWith(deploymentBase) ||
    isFileLinkPath(link.pathname, deploymentBase) ||
    link.search !== ""
  )
    return
  return link.pathname
}
