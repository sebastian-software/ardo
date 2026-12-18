/* eslint-disable max-lines */
import {
  Children,
  createContext,
  Fragment,
  isValidElement,
  type ReactElement,
  type ReactNode,
  use,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react"

import { matchesPath, type PathMatch } from "./path-match"
import type { LinkTarget } from "../shared/link-target"
import type { SidebarItem as SidebarItemType } from "../config/types"
import type { ArdoGeneratedSidebarProps } from "./GeneratedSidebar"
import type { GeneratedSidebarRecorder } from "./generated-sidebar-data"

import { useArdoLabels } from "../runtime/hooks"
import { ArdoActiveLink } from "../runtime/page"
import { useArdoPath } from "../runtime/page-context"
import { ChromeIcon } from "./chrome-icons"
import { joinClassNames } from "./classnames"
import { InlineScript } from "./inline-script"
import { ArdoRootContext } from "./layout-context"
import { resolveSectionIcon } from "./section-catalog"
import * as styles from "./Sidebar.css"
import { alignSidebarLink, SIDEBAR_SCROLL_SCRIPT } from "./sidebar-scroll"
import { warnEmptySidebar } from "./sidebar-warnings"
import { getNodeText } from "./text-content"
import { ArdoVersionControl } from "./site-controls"
import { ArdoMobilePanelContext } from "./site-controls-state"
import { type SidebarTabItem, SidebarTabs } from "./SidebarTabs"

/** Internal page path such as `/guide`. */
type RoutePath = string

// =============================================================================
// Sidebar Context
// =============================================================================

type SidebarContextValue = {
  currentPath: string
}

const SidebarContext = createContext<SidebarContextValue>({ currentPath: "" })
// Generated and manually composed items share the navigation's top-level list.
const SidebarListContext = createContext(false)

function subscribeNever(): () => void {
  return () => {
    // The server/client distinction never changes while the page is open.
  }
}
const afterHydration = () => false
const inServerMarkup = () => true

function useSidebarContext() {
  return use(SidebarContext)
}

// =============================================================================
// Sidebar Component Types
// =============================================================================

export type ArdoSidebarProps = {
  /**
   * Sidebar sections. Each section contributes one tab and one panel. Inside
   * `ArdoRoot`, leave this empty to get one section per top-level route folder.
   */
  children?: ReactNode
  /** Content rendered above navigation (e.g. search) */
  header?: ReactNode
  /** Additional CSS classes */
  className?: string
}

export type ArdoSidebarSectionProps = {
  /** Stable section id, usually matching a top-level route segment. */
  id: string
  /** Visible tab label. */
  label: string
  /** Landing route for the section tab. */
  to: RoutePath
  /**
   * Tab icon. Defaults to the catalog icon for known section ids such as
   * `guide`, `api` or `adr`; other ids get a text-only tab. Pass `null` to
   * drop the icon.
   */
  icon?: ReactNode
  /** Optional active-route override. Defaults to matching the first segment of `to`. */
  match?: PathMatch
  /** Sidebar content for this section. */
  children?: ReactNode
}

/**
 * Marker component for declaring one section tab and panel inside `ArdoSidebar`.
 *
 * `ArdoSidebar` reads this element's props before React renders it. When used
 * outside `ArdoSidebar`, it only renders its children.
 */
export function ArdoSidebarSection({
  children,
  icon,
  id,
  label,
  match,
  to,
}: ArdoSidebarSectionProps) {
  void icon
  void id
  void label
  void match
  void to
  return <>{children}</>
}

// =============================================================================
// Sidebar Main Component
// =============================================================================

/**
 * Sidebar component supporting JSX-first section composition.
 *
 * @example
 * ```tsx
 * <ArdoSidebar>
 *   <ArdoSidebarSection id="guide" label="Guide" to="/guide">
 *     <ArdoSidebarGroup title="Guide">
 *       <ArdoSidebarLink to="/guide/getting-started">Getting Started</ArdoSidebarLink>
 *     </ArdoSidebarGroup>
 *   </ArdoSidebarSection>
 * </ArdoSidebar>
 * ```
 */
export function ArdoSidebar({ children, header, className }: ArdoSidebarProps) {
  const pathname = useArdoPath()
  const labels = useArdoLabels()
  if (import.meta.env?.DEV === true && children == null && !use(ArdoRootContext)) {
    warnEmptySidebar()
  }
  const sections = getSidebarSectionElements(children)
  const activeSection =
    sections.length === 0
      ? undefined
      : (findMatchingSidebarSection(sections, pathname) ?? sections[0])
  const tabItems = sections.map((section) => sectionToTabItem(section, section === activeSection))
  const contextValue = useMemo(() => ({ currentPath: pathname }), [pathname])
  const inMobilePanel = use(ArdoMobilePanelContext)
  // Deep pages sit far down long trees. The inline script brings the current link into view
  // before the first paint; only the nav scrolls. It exists in server markup and during
  // hydration only, since React never runs a script it creates on the client.
  const rendersScrollScript = useSyncExternalStore(subscribeNever, afterHydration, inServerMarkup)
  const navRef = useRef<HTMLElement>(null)
  // Fallback for a blocked inline script, or a sidebar that was hidden at load: align once, as
  // soon as the nav has a height. A nav the script marked may have been scrolled by the reader
  // since, and a link that is already in view stays where it is.
  useEffect(() => {
    const nav = navRef.current
    // Test DOMs such as jsdom have no ResizeObserver.
    if (inMobilePanel || nav == null || typeof ResizeObserver !== "function") return
    if (nav.dataset.aligned != null) return
    const observer = new ResizeObserver(() => {
      if (nav.clientHeight === 0) return
      observer.disconnect()
      const link = nav.querySelector('a[aria-current="page"]')
      if (link != null) alignSidebarLink(nav, link)
    })
    observer.observe(nav)
    return () => observer.disconnect()
  }, [inMobilePanel])

  return (
    <SidebarContext value={contextValue}>
      <aside
        className={joinClassNames("ardo-sidebar", styles.sidebar, className)}
        aria-label={labels.sidebar.sections}
      >
        {/* A single section needs no switcher; its tree gets the full width. */}
        {tabItems.length > 1 && <SidebarTabs items={tabItems} />}
        <div className={`ardo-sidebar-panel ${styles.sidebarPanel}`}>
          {header != null && (
            <div className={`ardo-sidebar-header ${styles.sidebarHeader}`}>{header}</div>
          )}
          {/* The inline script adds data-aligned before hydration. */}
          <nav
            ref={navRef}
            suppressHydrationWarning
            aria-label={labels.sidebar.mainNavigation}
            className={`ardo-sidebar-nav ${styles.sidebarNav}`}
          >
            <SidebarListContext value>
              {activeSection != null ? (
                <ul className={`${styles.sidebarList} ${styles.sidebarList0}`}>
                  {activeSection.props.children}
                </ul>
              ) : children != null && sections.length === 0 ? (
                <ul className={`${styles.sidebarList} ${styles.sidebarList0}`}>{children}</ul>
              ) : null}
            </SidebarListContext>
          </nav>
          <ArdoVersionControl divided />
        </div>
      </aside>
      {rendersScrollScript && !inMobilePanel && (
        // Client builds leave the code out: it already ran from the server markup.
        <InlineScript code={import.meta.env?.SSR === false ? "" : SIDEBAR_SCROLL_SCRIPT} />
      )}
    </SidebarContext>
  )
}

// =============================================================================
// SidebarGroup Component
// =============================================================================

export type ArdoSidebarGroupProps = {
  /** Group title */
  title: string
  /** Optional link for the group title */
  to?: string
  /** Initial collapsed state (default: false) */
  collapsed?: boolean
  /** Whether group is collapsible (default: true if has children) */
  collapsible?: boolean
  /** Children (SidebarLink, nested SidebarGroup) */
  children?: ReactNode
  /** Additional CSS classes */
  className?: string
}

/**
 * Group component for organizing sidebar links.
 *
 * @example
 * ```tsx
 * <ArdoSidebarGroup title="Guide">
 *   <ArdoSidebarLink to="/guide/intro">Introduction</ArdoSidebarLink>
 *   <ArdoSidebarLink to="/guide/setup">Setup</ArdoSidebarLink>
 * </ArdoSidebarGroup>
 * ```
 *
 * @example With collapsible state
 * ```tsx
 * <ArdoSidebarGroup title="Advanced" collapsed>
 *   <ArdoSidebarLink to="/advanced/config">Configuration</ArdoSidebarLink>
 * </ArdoSidebarGroup>
 * ```
 */
export function ArdoSidebarGroup({
  title,
  to,
  collapsed: initialCollapsed = false,
  collapsible = true,
  children,
  className,
}: ArdoSidebarGroupProps) {
  const labels = useArdoLabels()
  const { currentPath } = useSidebarContext()
  const contentId = useId()

  // Check if any child is active
  const hasActiveChild = checkChildrenActive(children, currentPath)
  // A collapsed group still opens on the page that lives inside it.
  const [collapsed, setCollapsed] = useState(initialCollapsed && !hasActiveChild)

  const textClassName = [styles.sidebarText, hasActiveChild && "child-active"]
    .filter(Boolean)
    .join(" ")
  const textButtonClassName = [textClassName, styles.sidebarTextButton].join(" ")

  const hasChildren = Children.count(children) > 0
  const hasTo = (to ?? "") !== ""
  const canToggle = collapsible && hasChildren
  const toggleLabel = `${collapsed ? labels.sidebar.expand : labels.sidebar.collapse} ${title}`

  const itemClassName = sidebarItemClass(hasChildren, className)

  return (
    <li className={itemClassName}>
      <div className={styles.sidebarItemHeader}>
        {hasTo ? (
          <ArdoActiveLink
            to={to ?? "/"}
            end
            className={({ isActive }) =>
              joinClassNames("ardo-sidebar-link", textClassName, isActive && "active")
            }
          >
            {title}
          </ArdoActiveLink>
        ) : canToggle ? (
          <button
            type="button"
            className={textButtonClassName}
            onClick={() => {
              setCollapsed(!collapsed)
            }}
            aria-expanded={!collapsed}
            aria-controls={contentId}
            aria-label={toggleLabel}
          >
            <span>{title}</span>
            <CollapseChevron collapsed={collapsed} />
          </button>
        ) : (
          <span className={textClassName}>{title}</span>
        )}

        {canToggle && hasTo && (
          <button
            type="button"
            className={[styles.sidebarCollapse, collapsed && "collapsed"].filter(Boolean).join(" ")}
            onClick={() => {
              setCollapsed(!collapsed)
            }}
            aria-label={toggleLabel}
            aria-expanded={!collapsed}
            aria-controls={contentId}
          >
            <ChromeIcon name="chevron" />
          </button>
        )}
      </div>

      {hasChildren && (
        <div
          id={contentId}
          className={styles.sidebarCollapseWrapper}
          data-collapsed={collapsed}
          aria-hidden={collapsed}
          inert={collapsed}
        >
          <div className={styles.sidebarCollapseInner}>
            <ul className={`${styles.sidebarList} ${styles.sidebarList1}`}>{children}</ul>
          </div>
        </div>
      )}
    </li>
  )
}

// =============================================================================
// SidebarLink Component
// =============================================================================

export type ArdoSidebarLinkProps = LinkTarget & {
  /** Link text */
  children: ReactNode
  /** Short text displayed beside the link. */
  badge?: string
  /** Additional CSS classes */
  className?: string
}

/**
 * Sidebar navigation link. It is marked current only on its own page, not on pages below it.
 *
 * @example
 * ```tsx
 * <ArdoSidebarLink to="/guide/getting-started">Getting Started</ArdoSidebarLink>
 * ```
 */
export function ArdoSidebarLink({ to, href, children, badge, className }: ArdoSidebarLinkProps) {
  const baseClassName = joinClassNames("ardo-sidebar-link", styles.sidebarLink, className)
  return (
    <li className={styles.sidebarItem}>
      <ArdoActiveLink
        to={to ?? href}
        end
        className={({ isActive }) =>
          [baseClassName, isActive && "active"].filter(Boolean).join(" ")
        }
      >
        <SidebarItemLabel badge={badge}>{children}</SidebarItemLabel>
      </ArdoActiveLink>
    </li>
  )
}

// =============================================================================
// Internal: Data-driven sidebar rendering
// =============================================================================

type SidebarItemsProps = {
  items: SidebarItemType[]
  depth: number
}

export function SidebarItems({ items, depth }: SidebarItemsProps) {
  const hasList = use(SidebarListContext)
  // Top-level groups use typographic headings. Flat lists stay plain.
  const treeMode = depth === 0 && items.some((item) => (item.items?.length ?? 0) > 0)
  const depthClass = depth === 0 ? styles.sidebarList0 : styles.sidebarList1
  const listClassName = [styles.sidebarList, depthClass].join(" ")
  if (hasList && depth === 0)
    return <SidebarItemListItems items={items} depth={depth} treeMode={treeMode} />
  return (
    <ul className={listClassName}>
      <SidebarItemListItems items={items} depth={depth} treeMode={treeMode} />
    </ul>
  )
}

function SidebarItemListItems({
  items,
  depth,
  treeMode = false,
}: {
  items: SidebarItemType[]
  depth: number
  treeMode?: boolean
}) {
  return (
    <>
      {items.map((item) => (
        <SidebarItemComponent
          key={item.to ?? item.href ?? `${item.text}-${String(depth)}`}
          item={item}
          depth={depth}
          treeMode={treeMode}
        />
      ))}
    </>
  )
}

type SidebarItemComponentProps = {
  item: SidebarItemType
  depth: number
  treeMode?: boolean
}

function SidebarItemComponent({ item, depth, treeMode = false }: SidebarItemComponentProps) {
  return depth === 0 && treeMode ? (
    <SidebarGroupNode item={item} depth={depth} />
  ) : (
    <SidebarLeafItem item={item} depth={depth} />
  )
}

type SidebarItemState = {
  collapsed: boolean
  toggle: () => void
  contentId: string
  childItems: SidebarItemType[]
  hasChildren: boolean
  hasActiveChild: boolean
  hasItemLink: boolean
  isSelfActive: boolean
}

function useSidebarItem(item: SidebarItemType): SidebarItemState {
  const { currentPath } = useSidebarContext()
  const contentId = useId()
  const childItems = item.items ?? []
  const hasChildren = childItems.length > 0
  const hasActiveChild = sidebarItemsContainPath(childItems, currentPath)
  const hasItemLink = (item.to ?? item.href ?? "") !== ""
  const isSelfActive = hasItemLink && isSamePagePath(item.to, currentPath)
  // A collapsed group still opens on its own page and on the pages inside it.
  const [collapsed, setCollapsed] = useState(
    (item.collapsed ?? false) && !hasActiveChild && !isSelfActive
  )
  return {
    collapsed,
    toggle() {
      setCollapsed(!collapsed)
    },
    contentId,
    childItems,
    hasChildren,
    hasActiveChild,
    hasItemLink,
    isSelfActive,
  }
}

type ItemProps = {
  item: SidebarItemType
  depth: number
}

function sidebarItemClass(hasChildren: boolean, className?: string) {
  return joinClassNames(styles.sidebarItem, hasChildren && styles.sidebarItemGroup, className)
}

function sidebarItemsContainPath(items: SidebarItemType[], currentPath: string): boolean {
  return items.some(
    (item) =>
      isSamePagePath(item.to, currentPath) || sidebarItemsContainPath(item.items ?? [], currentPath)
  )
}

/** Page paths match with or without the folder slash, as in `useArdoActivePath`. */
function isSamePagePath(link: string | undefined, currentPath: string): boolean {
  return link != null && link !== "" && trimTrailingSlash(link) === trimTrailingSlash(currentPath)
}

function trimTrailingSlash(pathname: string): string {
  return pathname.length > 1 ? pathname.replace(/\/+$/u, "") : pathname
}

function useToggleAria() {
  const labels = useArdoLabels().sidebar
  return (collapsed: boolean, text: string) =>
    `${collapsed ? labels.expand : labels.collapse} ${text}`
}

/** Standalone chevron button shown alongside a linked (navigable) group title. */
function CollapseButton({
  item,
  state,
}: {
  item: SidebarItemType
  state: Pick<SidebarItemState, "collapsed" | "contentId" | "toggle">
}) {
  const toggleAria = useToggleAria()
  const { collapsed, toggle, contentId } = state
  return (
    <button
      type="button"
      className={[styles.sidebarCollapse, collapsed && "collapsed"].filter(Boolean).join(" ")}
      onClick={toggle}
      aria-label={toggleAria(collapsed, item.text)}
      aria-expanded={!collapsed}
      aria-controls={contentId}
    >
      <ChromeIcon name="chevron" />
    </button>
  )
}

function SidebarItemChildren({
  state,
  depth,
}: {
  state: Pick<SidebarItemState, "childItems" | "collapsed" | "contentId">
  depth: number
}) {
  return (
    <div
      id={state.contentId}
      className={styles.sidebarCollapseWrapper}
      data-collapsed={state.collapsed}
      aria-hidden={state.collapsed}
      inert={state.collapsed}
    >
      <div className={styles.sidebarCollapseInner}>
        <SidebarItems items={state.childItems} depth={depth + 1} />
      </div>
    </div>
  )
}

/**
 * Top-level entry in tree mode: a typographic group heading that highlights
 * when the section (or one of its children) is active.
 */
function SidebarGroupNode({ item, depth }: ItemProps) {
  const state = useSidebarItem(item)
  const toggleAria = useToggleAria()
  const { collapsed, toggle, contentId, hasChildren, hasActiveChild, hasItemLink, isSelfActive } =
    state
  const capsuleState = isSelfActive ? "active" : hasActiveChild ? "child-active" : ""
  const headerClassName = [styles.sidebarNodeHeader, capsuleState].filter(Boolean).join(" ")

  return (
    <li className={sidebarItemClass(hasChildren, item.className)}>
      <div className={headerClassName}>
        {hasItemLink ? (
          <ArdoActiveLink
            to={item.to ?? item.href ?? "/"}
            end
            className={`ardo-sidebar-link ${styles.sidebarNodeTitle}`}
          >
            <SidebarItemLabel badge={item.badge}>{item.text}</SidebarItemLabel>
          </ArdoActiveLink>
        ) : hasChildren ? (
          <button
            type="button"
            className={styles.sidebarNodeTitle}
            onClick={toggle}
            aria-expanded={!collapsed}
            aria-controls={contentId}
            aria-label={toggleAria(collapsed, item.text)}
          >
            <SidebarItemLabel badge={item.badge}>{item.text}</SidebarItemLabel>
          </button>
        ) : (
          <span className={styles.sidebarNodeTitle}>
            <SidebarItemLabel badge={item.badge}>{item.text}</SidebarItemLabel>
          </span>
        )}
        {hasChildren &&
          (hasItemLink ? (
            <CollapseButton item={item} state={state} />
          ) : (
            <CollapseChevron collapsed={collapsed} />
          ))}
      </div>
      {hasChildren && <SidebarItemChildren state={state} depth={depth} />}
    </li>
  )
}

/** Plain link/section used for nested entries and flat (non-tree) top-level lists. */
function SidebarLeafItem({ item, depth }: ItemProps) {
  const state = useSidebarItem(item)
  const toggleAria = useToggleAria()
  const { collapsed, toggle, contentId, hasChildren, hasActiveChild, hasItemLink } = state
  const linkClassName = joinClassNames(
    "ardo-sidebar-link",
    styles.sidebarLink,
    hasActiveChild && "child-active"
  )
  const textClassName = [styles.sidebarText, hasActiveChild && "child-active"]
    .filter(Boolean)
    .join(" ")

  return (
    <li className={sidebarItemClass(hasChildren, item.className)}>
      <div className={styles.sidebarItemHeader}>
        {hasItemLink ? (
          <ArdoActiveLink
            to={item.to ?? item.href ?? "/"}
            end
            className={({ isActive }) =>
              [linkClassName, isActive && "active"].filter(Boolean).join(" ")
            }
          >
            <SidebarItemLabel badge={item.badge}>{item.text}</SidebarItemLabel>
          </ArdoActiveLink>
        ) : hasChildren ? (
          <button
            type="button"
            className={[textClassName, styles.sidebarTextButton].join(" ")}
            onClick={toggle}
            aria-expanded={!collapsed}
            aria-controls={contentId}
            aria-label={toggleAria(collapsed, item.text)}
          >
            <span>
              <SidebarItemLabel badge={item.badge}>{item.text}</SidebarItemLabel>
            </span>
            <CollapseChevron collapsed={collapsed} />
          </button>
        ) : (
          <span className={textClassName}>
            <SidebarItemLabel badge={item.badge}>{item.text}</SidebarItemLabel>
          </span>
        )}
        {hasChildren && hasItemLink && <CollapseButton item={item} state={state} />}
      </div>
      {hasChildren && <SidebarItemChildren state={state} depth={depth} />}
    </li>
  )
}

function SidebarItemLabel({ children, badge }: { children: ReactNode; badge?: string }) {
  if (badge == null || badge === "") return children
  return (
    <>
      {children} <span className={styles.sidebarBadge}>{badge}</span>
    </>
  )
}

function CollapseChevron({ collapsed }: { collapsed: boolean }) {
  return (
    <span
      className={[styles.sidebarToggleChevron, collapsed && "collapsed"].filter(Boolean).join(" ")}
      aria-hidden="true"
    >
      <ChromeIcon name="chevron" />
    </span>
  )
}

// =============================================================================
// Utility Functions
// =============================================================================

export function isArdoSidebarElement(child: ReactNode): child is ReactElement<ArdoSidebarProps> {
  return isValidElement<ArdoSidebarProps>(child) && child.type === ArdoSidebar
}

/**
 * How sidebar items read generated sidebars: through an optional recorder, or, with `false`,
 * not at all.
 */
type GeneratedSidebarReads = GeneratedSidebarRecorder | undefined | false

/**
 * The sidebar's active section and items, for breadcrumbs and prev/next links. `record`
 * receives the generated sidebars the items come from. A path outside every section falls back
 * to the first one; with `generatedOnFallback: false`, that fallback keeps only the links the
 * site wrote, reads none of the section's generated sidebars, and applies only to a page among
 * those links.
 */
export function resolveArdoSidebarNavigation(
  sidebar: ReactNode,
  currentPath: string,
  {
    record,
    generatedOnFallback = true,
  }: { record?: GeneratedSidebarRecorder; generatedOnFallback?: boolean } = {}
): { items: SidebarItemType[]; section?: Pick<SidebarItemType, "text" | "to"> } {
  if (!isArdoSidebarElement(sidebar)) return { items: [] }

  const sections = getSidebarSectionElements(sidebar.props.children)
  if (sections.length === 0) {
    return { items: sidebarItemsFromChildren(sidebar.props.children, currentPath, record) }
  }

  const [firstSection] = sections
  const matchingSection = findMatchingSidebarSection(sections, currentPath)
  const activeSection = matchingSection ?? firstSection
  const authoredOnly = matchingSection == null && !generatedOnFallback
  const { children, label, to } = activeSection.props
  const items = sidebarItemsFromChildren(children, currentPath, authoredOnly ? false : record)
  // Without its generated sidebars, the fallback section only belongs to a page it links to.
  if (authoredOnly && !sidebarItemsContainPath(items, currentPath)) return { items: [] }
  return {
    items,
    section: { text: label, to: routePathToString(to) },
  }
}

function getSidebarSectionElements(
  children: ReactNode
): Array<ReactElement<ArdoSidebarSectionProps>> {
  return flattenSidebarChildren(children).filter((child) => isSidebarSectionElement(child))
}

function isSidebarSectionElement(child: ReactNode): child is ReactElement<ArdoSidebarSectionProps> {
  return isValidElement<ArdoSidebarSectionProps>(child) && child.type === ArdoSidebarSection
}

function findMatchingSidebarSection(
  sections: Array<ReactElement<ArdoSidebarSectionProps>>,
  pathname: string
): ReactElement<ArdoSidebarSectionProps> | undefined {
  return sections.find((section) => sidebarSectionMatchesPath(section, pathname))
}

function sidebarSectionMatchesPath(
  section: ReactElement<ArdoSidebarSectionProps>,
  pathname: string
): boolean {
  const { match, to } = section.props
  if (match != null) return matchesPath(pathname, match)

  const targetPath = routePathToString(to)
  if (targetPath === undefined) return false

  const firstSegment = targetPath.split("/").find((segment) => segment !== "")
  if (firstSegment === undefined) return pathname === "/" || pathname === ""

  const root = `/${firstSegment}`
  return pathname === root || pathname.startsWith(`${root}/`)
}

function sectionToTabItem(
  section: ReactElement<ArdoSidebarSectionProps>,
  active: boolean
): SidebarTabItem {
  const { icon, id, label, to } = section.props
  return { active, icon: icon === undefined ? resolveSectionIcon(id) : icon, key: id, label, to }
}

function routePathToString(to: RoutePath | undefined): string | undefined {
  return typeof to === "string" ? to : undefined
}

function sidebarItemsFromChildren(
  children: ReactNode,
  currentPath: string,
  generated: GeneratedSidebarReads
): SidebarItemType[] {
  const items: SidebarItemType[] = []

  for (const child of flattenSidebarChildren(children)) {
    items.push(...sidebarItemsFromChild(child, currentPath, generated))
  }

  return items
}

function sidebarItemsFromChild(
  child: ReactNode,
  currentPath: string,
  generated: GeneratedSidebarReads
): SidebarItemType[] {
  if (!isValidElement(child)) return []
  if (isSidebarLinkElement(child)) return [sidebarItemFromLink(child)]
  if (isSidebarGroupElement(child)) return [sidebarItemFromGroup(child, currentPath, generated)]
  if (isGeneratedSidebarElement(child)) {
    if (generated === false) return []
    return generatedSidebarItemsFromElement(child, currentPath, generated)
  }
  return []
}

function sidebarItemFromLink(child: ReactElement<ArdoSidebarLinkProps>): SidebarItemType {
  return {
    text: textFromNode(child.props.children),
    ...(child.props.href != null ? { href: child.props.href } : { to: child.props.to }),
  }
}

function sidebarItemFromGroup(
  child: ReactElement<ArdoSidebarGroupProps>,
  currentPath: string,
  generated: GeneratedSidebarReads
): SidebarItemType {
  const childItems = sidebarItemsFromChildren(child.props.children, currentPath, generated)
  return {
    text: child.props.title,
    to: routePathToString(child.props.to),
    collapsed: child.props.collapsed,
    items: childItems.length === 0 ? undefined : childItems,
  }
}

function flattenSidebarChildren(children: ReactNode): ReactNode[] {
  const result: ReactNode[] = []
  for (const child of Children.toArray(children)) {
    if (isValidElement<{ children?: ReactNode }>(child) && child.type === Fragment) {
      result.push(...flattenSidebarChildren(child.props.children))
    } else {
      result.push(child)
    }
  }
  return result
}

/** A link's label for prev/next and breadcrumbs, including text inside `<code>` or other markup. */
function textFromNode(node: ReactNode): string {
  const text = getNodeText(node).replaceAll(/\s+/gu, " ").trim()
  return text === "" ? "Untitled" : text
}

function isSidebarChildActive(child: ReactElement, currentPath: string): boolean {
  if (isSidebarLinkElement(child)) {
    return isSamePagePath(child.props.to, currentPath)
  }
  if (isSidebarGroupElement(child)) {
    const groupProps = child.props
    return (
      isSamePagePath(groupProps.to, currentPath) ||
      (groupProps.children != null && checkChildrenActive(groupProps.children, currentPath))
    )
  }
  if (isGeneratedSidebarElement(child)) {
    return sidebarItemsContainPath(
      generatedSidebarItemsFromElement(child, currentPath, undefined),
      currentPath
    )
  }
  return false
}

function checkChildrenActive(children: ReactNode, currentPath: string): boolean {
  return flattenSidebarChildren(children).some(
    (child) => isValidElement(child) && isSidebarChildActive(child, currentPath)
  )
}

function isSidebarLinkElement(child: ReactElement): child is ReactElement<ArdoSidebarLinkProps> {
  return child.type === ArdoSidebarLink
}

function isSidebarGroupElement(child: ReactElement): child is ReactElement<ArdoSidebarGroupProps> {
  return child.type === ArdoSidebarGroup
}

function isGeneratedSidebarElement(
  child: ReactElement
): child is ReactElement<ArdoGeneratedSidebarProps> {
  return typeof generatedSidebarItemsResolver(child) === "function"
}

function generatedSidebarItemsFromElement(
  child: ReactElement<ArdoGeneratedSidebarProps>,
  currentPath: string,
  record: GeneratedSidebarRecorder | undefined
): SidebarItemType[] {
  return generatedSidebarItemsResolver(child)?.(child.props, currentPath, record) ?? []
}

function generatedSidebarItemsResolver(child: ReactElement) {
  return hasGeneratedSidebarItemsResolver(child.type)
    ? child.type.ardoGeneratedSidebarItems
    : undefined
}

function hasGeneratedSidebarItemsResolver(value: unknown): value is {
  ardoGeneratedSidebarItems: (
    props: ArdoGeneratedSidebarProps,
    pathname?: string,
    record?: GeneratedSidebarRecorder
  ) => SidebarItemType[]
} {
  if (typeof value !== "function") return false
  if (!("ardoGeneratedSidebarItems" in value)) return false
  return typeof value.ardoGeneratedSidebarItems === "function"
}
