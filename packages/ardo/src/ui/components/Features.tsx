import type { OptionalLinkTarget } from "../../shared/link-target"
import type { ReactNode } from "react"

import { useArdoLabels } from "../../runtime/hooks"
import { ArdoLink } from "../../runtime/page"

import { joinClassNames } from "../classnames"
import * as styles from "./Features.css"

export type ArdoFeaturesProps = {
  /** Feature cards as children */
  children: ReactNode
  /** Section title */
  title?: string
  /** Section subtitle */
  subtitle?: string
  /** Additional CSS class */
  className?: string
}

export type ArdoFeatureCardProps = OptionalLinkTarget & {
  /** Feature title */
  title: string
  /** Icon as ReactNode (emoji, SVG icon component, or any JSX) */
  icon?: ReactNode
  /** Feature description as children */
  children: ReactNode
  /** Link text. Defaults to `labels.features.learnMore`, named after the card for screen readers. */
  linkText?: string
  /** Additional CSS class */
  className?: string
}

/**
 * Individual feature card component.
 *
 * @example
 * ```tsx
 * import { Zap } from "ardo/icons"
 *
 * <ArdoFeatureCard title="Fast" icon={<Zap size={28} />}>
 *   Lightning fast builds with Vite
 * </ArdoFeatureCard>
 * ```
 */
export function ArdoFeatureCard({
  title,
  icon,
  children,
  to,
  href,
  linkText,
  className,
}: ArdoFeatureCardProps) {
  const hasIcon = icon != null
  const link = to ?? href
  const labels = useArdoLabels().features

  return (
    <div className={joinClassNames(styles.feature, className)}>
      {hasIcon && <div className={styles.featureIcon}>{icon}</div>}
      <h3 className={styles.featureTitle}>{title}</h3>
      <div className={styles.featureDetails}>{children}</div>
      {link != null && link !== "" && (
        <ArdoLink
          to={link}
          className={styles.featureLink}
          // The default text repeats on every card, so name the link after its card.
          aria-label={linkText == null ? labels.learnMoreAbout(title) : undefined}
        >
          {linkText ?? labels.learnMore}
        </ArdoLink>
      )}
    </div>
  )
}

/**
 * Features grid component for displaying multiple feature cards.
 *
 * @example
 * ```tsx
 * <ArdoFeatures title="Key Features" subtitle="Everything you need">
 *   <ArdoFeatureCard title="React-First" icon="⚛️">Built on React.</ArdoFeatureCard>
 *   <ArdoFeatureCard title="Fast" icon="⚡">Powered by Vite.</ArdoFeatureCard>
 * </ArdoFeatures>
 * ```
 */
export function ArdoFeatures({ children, title, subtitle, className }: ArdoFeaturesProps) {
  const hasTitle = (title ?? "") !== ""
  const hasSubtitle = (subtitle ?? "") !== ""
  const hasHeader = hasTitle || hasSubtitle

  return (
    <section className={joinClassNames(styles.features, className)}>
      {hasHeader && (
        <div className={styles.featuresHeader}>
          {hasTitle && <h2 className={styles.featuresTitle}>{title}</h2>}
          {hasSubtitle && <p className={styles.featuresSubtitle}>{subtitle}</p>}
        </div>
      )}
      <div className={styles.featuresContainer}>{children}</div>
    </section>
  )
}
