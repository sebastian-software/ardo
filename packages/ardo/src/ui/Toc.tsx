import { type RefObject, useEffect, useRef, useState, useSyncExternalStore } from "react"

import type { TOCItem } from "../config/types"

import { flattenToc } from "../markdown/toc"

import { useArdoLabels, useArdoSiteConfig, useArdoTOC } from "../runtime/hooks"
import { useDomToc } from "./dom-toc"
import * as styles from "./Toc.css"
import {
  findPassedHeadingId,
  resolveTocScrollRegion,
  revealActiveTocLink,
  scrollToHeading,
} from "./toc-navigation"

export type ArdoTOCProps = {
  /** Label for the TOC heading (default: "On this page") */
  label?: string
  /** Use a native disclosure for the compact outline above an article. */
  collapsible?: boolean
  /** Use build-time metadata (default), or discover article headings after hydration. */
  source?: "metadata" | "dom"
  /** DOM mode's content selector. Defaults to the article body, then #main-content. */
  scope?: string
}

function readScrollRegionSnapshot() {
  const { root, height } = resolveTocScrollRegion()
  return `${root == null ? "viewport" : "main"}:${height}`
}

function serverScrollRegionSnapshot() {
  return ""
}

function subscribeToScrollRegion(onChange: () => void) {
  globalThis.addEventListener("resize", onChange)
  return () => {
    globalThis.removeEventListener("resize", onChange)
  }
}

/** The outline of the current page. It links to each heading and marks the section in view. */
export function ArdoTOC(props: ArdoTOCProps = {}) {
  const { label: labelProp, collapsible = false, source = "metadata", scope } = props
  const toc = useDomToc(useArdoTOC(), { source, scope })
  const siteConfig = useArdoSiteConfig()
  const labels = useArdoLabels()
  const compactRef = useRef<HTMLDetailsElement>(null)
  const desktopRef = useRef<HTMLElement>(null)
  const { activeId, handleClickItem, scrollSnapshot } = useActiveHeading(toc, compactRef)

  useEffect(() => {
    if (desktopRef.current != null) revealActiveTocLink(desktopRef.current)
  }, [activeId, scrollSnapshot])

  const label = labelProp ?? siteConfig.tocLabel ?? labels.toc.label

  if (toc.length === 0) {
    return null
  }

  if (collapsible) {
    return (
      <CompactTOC
        ref={compactRef}
        label={label}
        navLabel={labels.toc.navLabel}
        items={toc}
        activeId={activeId}
        onClickItem={handleClickItem}
      />
    )
  }

  return (
    <aside ref={desktopRef} className={`ardo-toc ${styles.toc}`}>
      <div>
        <h3 className={styles.tocTitle}>{label}</h3>
        <nav aria-label={labels.toc.navLabel}>
          <TOCItems items={toc} activeId={activeId} onClickItem={handleClickItem} />
        </nav>
      </div>
    </aside>
  )
}

/** The heading whose section is in view, paused while an outline click scrolls the page. */
function useActiveHeading(toc: TOCItem[], compactRef: RefObject<HTMLDetailsElement | null>) {
  const [activeId, setActiveId] = useState<string>("")
  const scrollSnapshot = useSyncExternalStore(
    subscribeToScrollRegion,
    readScrollRegionSnapshot,
    serverScrollRegionSnapshot
  )
  const isClickScrollingRef = useRef(false)
  const endClickScrollRef = useRef<() => void>(undefined)

  useEffect(() => {
    if (
      toc.length === 0 ||
      scrollSnapshot === "" ||
      typeof globalThis.IntersectionObserver !== "function"
    )
      return

    const scrollRegion = resolveTocScrollRegion()

    const headingElements = flattenToc(toc)
      .map((item) => document.getElementById(item.id))
      .filter((element) => element != null)
    if (headingElements.length === 0) return

    const bandHeight = getHeadingBandHeight(scrollRegion, compactRef.current?.offsetHeight ?? 0)
    const updateActiveHeading = () => {
      if (isClickScrollingRef.current) return
      const rootTop = scrollRegion.root?.getBoundingClientRect().top ?? 0
      setActiveId(findPassedHeadingId(headingElements, rootTop + bandHeight) ?? "")
    }
    const bandTop = 20
    const bandBottomMargin = scrollRegion.height - bandHeight
    const observer = new IntersectionObserver(updateActiveHeading, {
      root: scrollRegion.root,
      // Vertical percentage margins resolve against width; pixels keep the band nonempty.
      rootMargin: `-${bandTop}px 0px -${bandBottomMargin}px 0px`,
      threshold: 0,
    })

    for (const element of headingElements) {
      observer.observe(element)
    }

    const stopWatchingJumps = watchScrollJumps(
      scrollRegion.root,
      bandHeight - bandTop,
      updateActiveHeading
    )
    return () => {
      observer.disconnect()
      stopWatchingJumps()
    }
  }, [toc, compactRef, scrollSnapshot])

  useEffect(() => () => endClickScrollRef.current?.(), [])

  const handleClickItem = (id: string) => {
    endClickScrollRef.current?.()
    setActiveId(id)
    isClickScrollingRef.current = true
    const container = scrollToHeading(id)
    // Re-enable observer after scroll finishes
    const onScrollEnd = () => {
      isClickScrollingRef.current = false
      container.removeEventListener("scrollend", onScrollEnd)
      clearTimeout(fallback)
      endClickScrollRef.current = undefined
    }
    container.addEventListener("scrollend", onScrollEnd, { once: true })
    // Fallback for browsers without scrollend
    const fallback = setTimeout(onScrollEnd, 1000)
    endClickScrollRef.current = onScrollEnd
  }

  return { activeId, handleClickItem, scrollSnapshot }
}

function getHeadingBandHeight(
  { root, height }: ReturnType<typeof resolveTocScrollRegion>,
  outlineHeight: number
) {
  const minimum = height - Math.round(height * 0.85)
  if (outlineHeight === 0) return minimum

  const scrollPadding =
    Number.parseFloat(getComputedStyle(root ?? document.documentElement).scrollPaddingTop) || 0
  // Include the anchor inset below the compact trigger and allow for rounded scroll offsets.
  return Math.min(height, Math.max(minimum, outlineHeight + scrollPadding + 1))
}

function watchScrollJumps(root: HTMLElement | null, bandSize: number, onJump: () => void) {
  const scroller = root ?? document
  const readScrollTop = () => root?.scrollTop ?? globalThis.scrollY
  let previousScrollTop = readScrollTop()
  let frame = 0

  // Large scroll jumps can skip the observer's band entirely.
  const onScroll = () => {
    const currentScrollTop = readScrollTop()
    const distance = Math.abs(currentScrollTop - previousScrollTop)
    previousScrollTop = currentScrollTop
    if (distance < bandSize || frame !== 0) return
    frame = requestAnimationFrame(() => {
      frame = 0
      onJump()
    })
  }
  scroller.addEventListener("scroll", onScroll, { passive: true })
  return () => {
    scroller.removeEventListener("scroll", onScroll)
    cancelAnimationFrame(frame)
  }
}

function CompactTOC({
  label,
  navLabel,
  items,
  activeId,
  onClickItem,
  ref,
}: TOCItemsProps & {
  label: string
  navLabel: string
  ref: RefObject<HTMLDetailsElement | null>
}) {
  const activeHeading =
    activeId === "" ? undefined : flattenToc(items).find((item) => item.id === activeId)
  return (
    <details ref={ref} className={`ardo-page-outline ${styles.compactToc}`}>
      <summary className={styles.compactSummary}>{activeHeading?.text ?? label}</summary>
      <nav aria-label={navLabel} className={styles.compactNav}>
        <TOCItems
          items={items}
          activeId={activeId}
          onClickItem={(id) => {
            if (ref.current != null) ref.current.open = false
            onClickItem(id)
          }}
        />
      </nav>
    </details>
  )
}

type TOCItemsProps = {
  items: TOCItem[]
  activeId: string
  onClickItem: (id: string) => void
}

function TOCItems({ items, activeId, onClickItem }: TOCItemsProps) {
  return (
    <ul className={styles.tocList}>
      {items.map((item) => (
        <TOCItemComponent key={item.id} item={item} activeId={activeId} onClickItem={onClickItem} />
      ))}
    </ul>
  )
}

type TOCItemComponentProps = {
  item: TOCItem
  activeId: string
  onClickItem: (id: string) => void
}

function TOCItemComponent({ item, activeId, onClickItem }: TOCItemComponentProps) {
  const isActive = item.id === activeId
  const hasActiveChild = hasActiveDescendant(item, activeId)

  return (
    <li>
      <a
        href={`#${item.id}`}
        aria-current={isActive ? "location" : undefined}
        className={[
          "ardo-toc-link",
          styles.tocLink,
          item.level === 3 && styles.tocLink3,
          item.level === 4 && styles.tocLink4,
          isActive && "active",
          hasActiveChild && "child-active",
        ]
          .filter(Boolean)
          .join(" ")}
        onClick={(e) => {
          if (
            e.defaultPrevented ||
            e.button !== 0 ||
            e.metaKey ||
            e.ctrlKey ||
            e.shiftKey ||
            e.altKey
          )
            return
          e.preventDefault()
          onClickItem(item.id)
        }}
      >
        {item.text}
      </a>
      {item.children && item.children.length > 0 && (
        <TOCItems items={item.children} activeId={activeId} onClickItem={onClickItem} />
      )}
    </li>
  )
}

function hasActiveDescendant(item: TOCItem, activeId: string): boolean {
  if (!item.children) return false

  for (const child of item.children) {
    if (child.id === activeId) return true
    if (hasActiveDescendant(child, activeId)) return true
  }

  return false
}
