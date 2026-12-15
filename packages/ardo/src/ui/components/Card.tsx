import type { OptionalLinkTarget } from "../../shared/link-target"
import type { ReactNode } from "react"

import { ArdoLink } from "../../runtime/page"

import * as styles from "./Card.css"
import { ArdoIcon } from "./Icon"

export type ArdoCardGroupColumns = 1 | 2 | 3 | 4

export type ArdoCardGroupProps = {
  /** Cards to display in the group. */
  children: ReactNode
  /** Preferred number of columns on wide screens. */
  cols?: ArdoCardGroupColumns
  /** Additional CSS class. */
  className?: string
}

export type ArdoCardProps = OptionalLinkTarget & {
  /** Card title. */
  title: string
  /** Optional built-in or custom registered icon name, or a React node. */
  icon?: ReactNode | string
  /** Card content. */
  children?: ReactNode
  /** Additional CSS class. */
  className?: string
}

function CardIcon({ icon }: { icon: ReactNode | string }) {
  return (
    <span className={styles.cardIcon} aria-hidden="true">
      {typeof icon === "string" ? <ArdoIcon name={icon} size={20} /> : icon}
    </span>
  )
}

function CardTitleLink({
  target,
  title,
  external,
}: {
  target: string
  title: string
  external: boolean
}) {
  if (external) {
    return (
      <a className={styles.cardTitleLink} href={target} target="_blank" rel="noopener noreferrer">
        {title}
      </a>
    )
  }

  return (
    <ArdoLink className={styles.cardTitleLink} to={target}>
      {title}
    </ArdoLink>
  )
}

/**
 * General-purpose documentation card.
 *
 * Cards can be static content blocks or clickable navigation items when `to` or `href` is provided.
 * A linked card links its title and stretches that link over the card, so the body can
 * still contain its own links.
 */
export function ArdoCard({ title, icon, children, to, href, className }: ArdoCardProps) {
  const target = to ?? href
  const isLinked = target != null && target !== ""
  const baseClassName = isLinked ? styles.cardLink : styles.card
  const cardClassName = className == null ? baseClassName : `${baseClassName} ${className}`

  return (
    <div className={`ardo-card ${cardClassName}`}>
      <div className={styles.cardHeader}>
        {icon != null && <CardIcon icon={icon} />}
        <h3 className={`ardo-card-title ${styles.cardTitle}`}>
          {isLinked ? (
            <CardTitleLink target={target} external={href != null} title={title} />
          ) : (
            title
          )}
        </h3>
      </div>
      {children != null && <div className={`ardo-card-body ${styles.cardBody}`}>{children}</div>}
    </div>
  )
}

/**
 * Responsive grid for documentation cards.
 */
export function ArdoCardGroup({ children, cols = 2, className }: ArdoCardGroupProps) {
  const groupClassName = className == null ? styles.cardGroup : `${styles.cardGroup} ${className}`

  return (
    <div className={`ardo-card-group ${groupClassName}`} data-cols={cols}>
      {children}
    </div>
  )
}
