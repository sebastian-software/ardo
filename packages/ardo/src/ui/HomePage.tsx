import type { ReactNode } from "react"

import { useArdoConfig, useArdoPageData } from "../runtime/hooks"
import { ArdoFeatureCard, ArdoFeatures } from "./components/Features"
import { HeroActionButton, HeroImage } from "./components/Hero"
import * as heroStyles from "./components/Hero.css"
import { ArdoFooter } from "./Footer"
import { ArdoHeader } from "./Header"
import * as layoutStyles from "./Layout.css"

export type ArdoHomePageProps = {
  /** Custom header element. Defaults to the standard ArdoHeader. */
  header?: ReactNode
  /** Custom footer element. Defaults to the standard ArdoFooter. */
  footer?: ReactNode
}

function HomeHeroSection({
  hero,
  fallbackTitle,
}: {
  hero: NonNullable<ReturnType<typeof useArdoPageData>>["frontmatter"]["hero"]
  fallbackTitle: string
}) {
  if (hero === undefined) return null
  const heroImage = hero.image
  const heroActions = hero.actions ?? []
  const heroName = hero.name ?? ""
  return (
    <section className={heroStyles.hero}>
      <div className={heroStyles.heroContainer}>
        <HeroImage image={heroImage} name={heroName !== "" ? heroName : fallbackTitle} />
        <div>
          {heroName !== "" && <h1 className={heroStyles.heroName}>{heroName}</h1>}
          {(hero.text ?? "") !== "" && <p className={heroStyles.heroText}>{hero.text}</p>}
          {(hero.tagline ?? "") !== "" && <p className={heroStyles.heroTagline}>{hero.tagline}</p>}
          {heroActions.length > 0 && (
            <div className={heroStyles.heroActions}>
              {heroActions.map((action) => (
                <HeroActionButton
                  key={`${action.to ?? action.href}-${action.text}`}
                  action={action}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

function HomeFeaturesSection({
  features,
}: {
  features: NonNullable<ReturnType<typeof useArdoPageData>>["frontmatter"]["features"]
}) {
  const safeFeatures = features ?? []
  if (safeFeatures.length === 0) return null
  return (
    <ArdoFeatures>
      {safeFeatures.map((feature) => (
        <ArdoFeatureCard
          key={feature.to ?? feature.href ?? feature.title}
          title={feature.title}
          icon={feature.icon}
          {...(feature.href != null ? { href: feature.href } : { to: feature.to })}
          linkText={feature.linkText}
        >
          {feature.details}
        </ArdoFeatureCard>
      ))}
    </ArdoFeatures>
  )
}

/**
 * A home page with its own header and footer, built from the `hero` and `features` frontmatter
 * of the current page. Inside `ArdoRoot`, write the home page as a TSX route with `ArdoHero`
 * instead.
 */
export function ArdoHomePage({ header, footer }: ArdoHomePageProps = {}) {
  const pageData = useArdoPageData()
  const config = useArdoConfig()

  return (
    <div className={layoutStyles.home}>
      {header === undefined ? <ArdoHeader title={config.title} /> : header}
      <main className={layoutStyles.homeMain}>
        <HomeHeroSection hero={pageData?.frontmatter.hero} fallbackTitle={config.title} />
        <HomeFeaturesSection features={pageData?.frontmatter.features} />
      </main>
      {footer === undefined ? <ArdoFooter /> : footer}
    </div>
  )
}
