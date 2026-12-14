import { isValidElement, type ReactElement, type ReactNode } from "react"
import { ArdoLink } from "../../runtime/page"
import { isExternalUrl } from "../../shared/url"

import { joinClassNames } from "../classnames"
import * as styles from "./Hero.css"

/** Internal route path */
type RoutePath = string

export type ArdoHeroAction = {
  /** Button text */
  text: string
  /** Link destination - internal route path or external URL */
  link: RoutePath
  /** Visual theme: "brand" for primary, "alt" for secondary */
  theme?: "alt" | "brand"
  /** Optional icon as ReactNode (e.g. a Streamline Core component) */
  icon?: ReactNode
}

export type ArdoHeroImage = {
  /** Image for light mode */
  light: string
  /** Image for dark mode */
  dark?: string
  /** Alt text for the image */
  alt?: string
}

export type ArdoHeroProps = {
  /** Large title displayed prominently */
  name?: string
  /** Secondary text below the name */
  text?: string
  /** Descriptive tagline */
  tagline?: string
  /**
   * Hero image. A string URL or a light/dark object renders an `<img>`; a
   * React element (e.g. an inline SVG mark) is rendered as-is so it can be
   * tinted with currentColor and scale crisply.
   */
  image?: ArdoHeroImage | ReactElement | string
  /** Call-to-action buttons */
  actions?: ArdoHeroAction[]
  /** Additional CSS class */
  className?: string
  /** Version string displayed as a pill badge above the name */
  version?: string
}

function HeroActionButton({ action }: { action: ArdoHeroAction }) {
  const link = action.link
  const isExternal = typeof link === "string" && isExternalUrl(link)
  const cls = `${styles.heroAction} ${action.theme === "alt" ? styles.heroActionAlt : styles.heroActionBrand}`
  const content = (
    <>
      {action.icon}
      {action.text}
    </>
  )

  if (isExternal) {
    return (
      <a href={link} className={cls} target="_blank" rel="noopener noreferrer">
        {content}
      </a>
    )
  }
  return (
    <ArdoLink to={link} className={cls}>
      {content}
    </ArdoLink>
  )
}

/** The hero image; a `{ light, dark }` pair switches with the color scheme. */
export function HeroImage({ image, name }: Pick<ArdoHeroProps, "image" | "name">) {
  if (isValidElement(image)) return <div>{image}</div>
  if (image == null) return null
  const light = typeof image === "string" ? image : image.light
  if (light === "") return null
  const dark = typeof image === "string" ? undefined : image.dark
  const alt = typeof image === "string" ? (name ?? "") : (image.alt ?? name ?? "")
  const hasDark = dark != null && dark !== ""
  return (
    <div>
      <img src={light} alt={alt} className={hasDark ? styles.heroImageLight : undefined} />
      {hasDark && <img src={dark} alt={alt} className={styles.heroImageDark} />}
    </div>
  )
}

/**
 * Hero section component for landing pages.
 *
 * @example
 * ```tsx
 * import { ArrowRight, Github } from "ardo/icons"
 *
 * <ArdoHero
 *   name="Ardo"
 *   text="React-first Documentation"
 *   tagline="Build beautiful documentation sites with React."
 *   image="/logo.svg"
 *   actions={[
 *     { text: "Get Started", link: "/guide/getting-started", theme: "brand", icon: <ArrowRight size={16} /> },
 *     { text: "GitHub", link: "https://github.com/...", theme: "alt", icon: <Github size={16} /> }
 *   ]}
 * />
 * ```
 */
export function ArdoHero({
  name,
  text,
  tagline,
  image,
  actions,
  className,
  version,
}: ArdoHeroProps) {
  return (
    <section className={joinClassNames(styles.hero, className)}>
      <div className={`${styles.heroContainer} ${styles.heroAnimate}`}>
        <HeroImage image={image} name={name} />
        <div>
          {(version ?? "") !== "" && <span className={styles.heroVersion}>v{version}</span>}
          {(name ?? "") !== "" && <h1 className={styles.heroName}>{name}</h1>}
          {(text ?? "") !== "" && <p className={styles.heroText}>{text}</p>}
          {(tagline ?? "") !== "" && <p className={styles.heroTagline}>{tagline}</p>}
          {(actions?.length ?? 0) > 0 && (
            <div className={styles.heroActions}>
              {actions?.map((action) => {
                const key =
                  typeof action.link === "string" ? `${action.link}-${action.text}` : action.text
                return <HeroActionButton key={key} action={action} />
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
