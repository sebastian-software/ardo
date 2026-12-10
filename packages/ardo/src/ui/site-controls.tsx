import { use } from "react"
import { useArdoHrefResolver, useArdoPath } from "../runtime/page-context"

import { useArdoConfig, useArdoLabels } from "../runtime/hooks"
import { useArdoLocale } from "../runtime/locale"
import { ChromeIcon } from "./chrome-icons"
import { joinClassNames } from "./classnames"
import * as headerStyles from "./Header.css"
import { useNavigationSelect } from "./navigation-select"
import * as styles from "./site-controls.css"
import {
  ArdoMobilePanelContext,
  useHasVersionSwitcher,
  useLocaleChoice,
  useVersionChoice,
  versionLabel,
} from "./site-controls-state"
import { getLocalizedPath, getVersionHref } from "./version-path"

export type ArdoVersionSwitcherProps = {
  /** Additional CSS classes for the control. */
  className?: string
}

export type ArdoVersionControlProps = ArdoVersionSwitcherProps & {
  /** Separate the control from the content above with a rule. */
  divided?: boolean
}

/**
 * Documentation version select. It keeps the reader on the same page in the
 * target version and renders nothing unless two or more versions exist.
 */
export function ArdoVersionSwitcher({ className }: ArdoVersionSwitcherProps) {
  const choice = useVersionChoice()
  const pathname = useArdoPath()
  const labels = useArdoLabels()
  const activeLocale = useArdoLocale()
  const i18n = useArdoConfig().i18n
  const locale = i18n === false || i18n == null ? undefined : activeLocale
  const select = useNavigationSelect(choice?.current.id ?? "", (id) => {
    const target = choice?.versions.find((version) => version.id === id)
    if (target == null) return
    globalThis.location.assign(
      `${getVersionHref(pathname, target.path, { locale, locales: target.locales })}${globalThis.location.search}${globalThis.location.hash}`
    )
  })
  if (choice == null) return null
  const { versions } = choice

  return (
    <span className={joinClassNames(headerStyles.selectControl, className)}>
      <select
        {...select}
        aria-label={labels.siteControls.version}
        className={headerStyles.versionSwitcher}
        title={labels.siteControls.version}
      >
        {versions.map((version) => (
          <option key={version.id} value={version.id}>
            {versionLabel(version)}
          </option>
        ))}
      </select>
      <ChromeIcon name="chevron" className={headerStyles.selectChevron} />
    </span>
  )
}

/** Documentation language select. Renders nothing unless two or more locales exist. */
export function ArdoLocaleSwitcher() {
  const choice = useLocaleChoice()
  const pathname = useArdoPath()
  const resolveHref = useArdoHrefResolver()
  const labels = useArdoLabels()
  const current = choice?.current ?? ""
  const select = useNavigationSelect(current, (target) => {
    globalThis.location.assign(
      `${resolveHref(getLocalizedPath(pathname, current, target))}${globalThis.location.search}${globalThis.location.hash}`
    )
  })
  if (choice == null) return null
  const { locales } = choice

  return (
    <span className={headerStyles.selectControl}>
      <ChromeIcon name="language" className={headerStyles.selectLeading} />
      <select
        {...select}
        aria-label={labels.siteControls.language}
        className={headerStyles.localeSwitcher}
        title={labels.siteControls.language}
      >
        {locales.map((locale) => (
          <option key={locale.id} value={locale.id} lang={locale.id}>
            {locale.label ?? locale.id}
          </option>
        ))}
      </select>
      <ChromeIcon name="chevron" className={headerStyles.selectChevron} />
    </span>
  )
}

/**
 * Version switcher with a visible label, for the end of the sidebar and the
 * footer of bare pages. The mobile menu shows its own, so it renders nothing
 * there.
 */
export function ArdoVersionControl({ className, divided = false }: ArdoVersionControlProps) {
  const inMobilePanel = use(ArdoMobilePanelContext)
  const hasVersions = useHasVersionSwitcher()
  const labels = useArdoLabels()
  if (inMobilePanel || !hasVersions) return null
  return (
    <div
      className={joinClassNames(
        "ardo-version-control",
        styles.versionControl,
        divided ? styles.versionControlDivided : undefined,
        className
      )}
    >
      <span className={styles.controlLabel}>{labels.siteControls.version}</span>
      <ArdoVersionSwitcher />
    </div>
  )
}

/**
 * Notice on any documentation version other than the latest, with a link to
 * the same page there. The latest version is the first entry of
 * `versioning.versions`.
 */
export function ArdoVersionBanner() {
  const activeLocale = useArdoLocale()
  const i18n = useArdoConfig().i18n
  const locale = i18n === false || i18n == null ? undefined : activeLocale
  const choice = useVersionChoice()
  const pathname = useArdoPath()
  const labels = useArdoLabels()
  if (choice == null || choice.current.id === choice.latest.id) return null
  return (
    <div className={joinClassNames("ardo-version-banner", styles.versionBanner)} role="note">
      <span>{labels.siteControls.olderVersion(versionLabel(choice.current))}</span>{" "}
      <a
        className={styles.versionBannerLink}
        href={getVersionHref(pathname, choice.latest.path, {
          locale,
          locales: choice.latest.locales,
        })}
      >
        {labels.siteControls.latestVersion(versionLabel(choice.latest))}
      </a>
    </div>
  )
}
