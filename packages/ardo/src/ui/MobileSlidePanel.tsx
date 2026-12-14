import { type MouseEvent, type ReactNode, type RefObject, useLayoutEffect, useRef } from "react"
import { ArdoLink } from "../runtime/page"

import { useArdoLabels } from "../runtime/hooks"
import { useArdoHomePath } from "../runtime/locale"
import { ChromeIcon } from "./chrome-icons"
import { joinClassNames } from "./classnames"
import { ArdoThemeToggle } from "./components/ThemeToggle"
import { logoLink, siteTitle } from "./Header.css"
import { type ArdoLogo, HeaderLogo } from "./HeaderLogo"
import * as styles from "./MobileSlidePanel.css"
import { handleModalKeyDown, openModal } from "./modal-focus"
import { getSidebarScrollTop } from "./sidebar-scroll"
import { ArdoLocaleSwitcher, ArdoVersionSwitcher } from "./site-controls"
import {
  ArdoMobilePanelContext,
  useHasLocaleSwitcher,
  useHasVersionSwitcher,
} from "./site-controls-state"
import * as controlStyles from "./site-controls.css"

export function MobileSlidePanel({
  id,
  logo,
  title,
  nav,
  actions,
  themeToggle = false,
  triggerRef,
  children,
  onClose,
}: {
  id?: string
  logo?: ArdoLogo
  title: string
  nav?: ReactNode
  /** Header actions such as social links, shown in the closing section. */
  actions?: ReactNode
  themeToggle?: boolean
  triggerRef: RefObject<HTMLButtonElement | null>
  children: ReactNode
  onClose: () => void
}) {
  const labels = useArdoLabels()
  const homePath = useArdoHomePath()
  const { panelRef, navRef } = useMobilePanel(triggerRef)

  return (
    <dialog
      id={id}
      ref={panelRef}
      className={joinClassNames("ardo-mobile-panel", styles.mobilePanel)}
      data-open="true"
      aria-modal="true"
      aria-label={
        title === ""
          ? labels.mobilePanel.navigationMenu
          : labels.mobilePanel.titledNavigationMenu(title)
      }
      onKeyDown={(event) => handleModalKeyDown(event, onClose)}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        if (clickedBackdrop(event)) onClose()
      }}
    >
      <div className={styles.mobilePanelHeader}>
        <ArdoLink
          to={homePath}
          className={logoLink}
          onClick={onClose}
          aria-label={title || labels.mobilePanel.home}
        >
          {logo != null ? (
            <HeaderLogo logo={logo} alt={title} />
          ) : (
            <span className={siteTitle}>{title || labels.mobilePanel.home}</span>
          )}
        </ArdoLink>
        <button
          type="button"
          className={styles.mobilePanelClose}
          onClick={onClose}
          aria-label={labels.mobilePanel.closeMenu}
        >
          <ChromeIcon name="close" />
        </button>
      </div>

      {nav != null && (
        <div
          ref={navRef}
          className={styles.mobilePanelNav}
          onClickCapture={handleLinkClick(onClose)}
        >
          {nav}
        </div>
      )}

      {children != null && (
        <div
          className={joinClassNames("ardo-mobile-panel-content", styles.mobilePanelSidebar)}
          onClickCapture={handleLinkClick(onClose)}
        >
          <ArdoMobilePanelContext value>{children}</ArdoMobilePanelContext>
        </div>
      )}

      <PanelSettings actions={actions} themeToggle={themeToggle} />
    </dialog>
  )
}

function useMobilePanel(triggerRef: RefObject<HTMLButtonElement | null>) {
  const panelRef = useRef<HTMLDialogElement>(null)
  const navRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const panel = panelRef.current
    if (panel == null) return
    const trigger = triggerRef.current
    hideRepeatedSectionLinks(panel, navRef.current)
    const closeModal = openModal(panel)
    focusActiveSidebarLink(panel)
    return () => {
      closeModal()
      trigger?.focus()
    }
  }, [triggerRef])
  return { panelRef, navRef }
}

function focusActiveSidebarLink(panel: HTMLDialogElement): void {
  const link = panel.querySelector<HTMLAnchorElement>('.ardo-sidebar-nav a[aria-current="page"]')
  if (link == null) return
  link.focus({ preventScroll: true })
  const scrollTop = getSidebarScrollTop(
    panel.getBoundingClientRect(),
    link.getBoundingClientRect(),
    {
      scrollTop: panel.scrollTop,
      alignIfVisible: true,
    }
  )
  if (scrollTop !== undefined) panel.scrollTop = scrollTop
}

function hideRepeatedSectionLinks(panel: HTMLElement, nav: HTMLElement | null): void {
  if (nav == null) return
  const sections = panel.querySelectorAll<HTMLAnchorElement>(".ardo-sidebar-tabs a[href]")
  const targets = new Set(Array.from(sections, (link) => link.href))
  if (targets.size === 0) return
  for (const link of nav.querySelectorAll<HTMLAnchorElement>("a[href]")) {
    if (targets.has(link.href)) link.hidden = true
  }
  const siteNav = nav.querySelector(":scope > .ardo-nav:only-child")
  // Keep the entire header slot when it contains a custom control or a unique link.
  if (
    siteNav != null &&
    siteNav.childElementCount > 0 &&
    [...siteNav.children].every((item) => item.matches("a[hidden]"))
  ) {
    nav.hidden = true
  }
}

/** Version, language, appearance and links, which the narrow header leaves out. */
function PanelSettings({ actions, themeToggle }: { actions?: ReactNode; themeToggle: boolean }) {
  const labels = useArdoLabels()
  const hasVersions = useHasVersionSwitcher()
  const hasLocales = useHasLocaleSwitcher()
  if (!hasVersions && !hasLocales && !themeToggle && actions == null) return null
  return (
    <div className={joinClassNames("ardo-mobile-panel-settings", controlStyles.panelSettings)}>
      {hasVersions && (
        <div className={controlStyles.panelSettingsRow}>
          <span>{labels.siteControls.version}</span>
          <ArdoVersionSwitcher />
        </div>
      )}
      {hasLocales && (
        <div className={controlStyles.panelSettingsRow}>
          <span>{labels.siteControls.language}</span>
          <ArdoLocaleSwitcher />
        </div>
      )}
      {themeToggle && (
        <div className={controlStyles.panelSettingsRow}>
          <span>{labels.siteControls.appearance}</span>
          <ArdoThemeToggle />
        </div>
      )}
      {actions != null && (
        <div className={controlStyles.panelSettingsRow}>
          <span>{labels.siteControls.links}</span>
          <span className={controlStyles.panelSettingsLinks}>{actions}</span>
        </div>
      )}
    </div>
  )
}

function clickedBackdrop(event: MouseEvent<HTMLDialogElement>): boolean {
  if (event.target !== event.currentTarget) return false
  const { top, right, bottom, left } = event.currentTarget.getBoundingClientRect()
  return (
    event.clientX < left || event.clientX >= right || event.clientY < top || event.clientY >= bottom
  )
}

function handleLinkClick(onClose: () => void) {
  return (event: MouseEvent<HTMLElement>) => {
    if (event.target instanceof HTMLElement && event.target.closest("a") !== null) {
      onClose()
    }
  }
}
