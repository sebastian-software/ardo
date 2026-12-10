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

export type ArdoCardProps = {
  /** Card title. */
  title: string
  /** Optional built-in or custom registered icon name, or a React node. */
  icon?: ReactNode | string
  /** Card content. */
  children?: ReactNode
  /** Optional destination. When set, the full card is clickable. */
  href?: string
  /** Additional CSS class. */
  className?: string
}

function isExternalHref(href: string): boolean {
  return href.startsWith("http://") || href.startsWith("https://") || href.startsWith("//")
}

function CardIcon({ icon }: { icon: ReactNode | string }) {
  return (
    <span className={styles.cardIcon} aria-hidden="true">
      {typeof icon === "string" ? <ArdoIcon name={icon} size={20} /> : icon}
    </span>
  )
}

function CardTitleLink({ href, title }: { href: string; title: string }) {
  if (isExternalHref(href)) {
    return (
      <a className={styles.cardTitleLink} href={href} target="_blank" rel="noopener noreferrer">
        {title}
      </a>
    )
  }

  return (
    <ArdoLink className={styles.cardTitleLink} to={href}>
      {title}
    </ArdoLink>
  )
}

/**
 * General-purpose documentation card.
 *
 * Cards can be static content blocks or clickable navigation items when `href` is provided.
 * A linked card links its title and stretches that link over the card, so the body can
 * still contain its own links.
 */
export function ArdoCard({ title, icon, children, href, className }: ArdoCardProps) {
  const isLinked = href != null && href !== ""
  const baseClassName = isLinked ? styles.cardLink : styles.card
  const cardClassName = className == null ? baseClassName : `${baseClassName} ${className}`

  return (
    <div className={cardClassName}>
      <div className={styles.cardHeader}>
        {icon != null && <CardIcon icon={icon} />}
        <h3 className={styles.cardTitle}>
          {isLinked ? <CardTitleLink href={href} title={title} /> : title}
        </h3>
      </div>
      {children != null && <div className={styles.cardBody}>{children}</div>}
    </div>
  )
}

/**
 * Responsive grid for documentation cards.
 */
export function ArdoCardGroup({ children, cols = 2, className }: ArdoCardGroupProps) {
  const groupClassName = className == null ? styles.cardGroup : `${styles.cardGroup} ${className}`

  return (
    <div className={groupClassName} data-cols={cols}>
      {children}
    </div>
  )
}
