import { t } from "@palamedes/core/macro"
import { Trans } from "@palamedes/react/macro"
import { getI18n } from "@palamedes/runtime"
import { lazy, Suspense } from "react"
import { translatedLabels } from "./i18n/labels"

import { useArdoPath, type ArdoMetaFunction } from "ardo/runtime"
import {
  ArdoErrorBoundary,
  ArdoRoot,
  ArdoFooter,
  ArdoHeader,
  ArdoHeaderActions,
  ArdoNav,
  ArdoNavLink,
  ArdoSidebar,
  ArdoSidebarSection,
  ArdoGeneratedSidebar,
  ArdoSocialLink,
  type ArdoThemeProps,
} from "ardo/ui"
import "./theme.css"

import logo from "./assets/logo.svg"

export const meta: ArdoMetaFunction = () => [
  { title: "Ardo" },
  { name: "description", content: t`Documentation for React teams` },
]

export const ErrorBoundary = ArdoErrorBoundary

// Only API reference pages use this wrapper, and only news pages show the post navigation, so
// neither loads with the other pages. Server rendering waits for both, and hydration keeps the
// server's markup until they arrive.
const LocalizedContent = lazy(async () => ({
  default: (await import("./i18n/Content")).LocalizedContent,
}))
const NewsNavigation = lazy(async () => import("./NewsNavigation"))

// The owl palette from the logo: olive brand, terracotta accent, and a barely
// warm off-white. The owl colors are calmer than Ardo's default, so chroma turns
// the brand down and the accent up; Ardo derives everything else.
const theme: ArdoThemeProps = {
  color: 123, // olive, the owl's body
  accent: 38, // terracotta, the owl's wing
  neutral: 95, // a barely warm off-white
  chroma: { color: 0.4, accent: 2, neutral: 1.6 },
  // Warnings take the owl's mustard, so they don't read as the accent.
  status: { warning: 72 },
  // Code sits on the off-white instead of a terracotta tint.
  light: { color: { codeBg: "oklch(0.973 0.006 95)", codeBorder: "oklch(0.9 0.009 95)" } },
  dark: { color: { codeBg: "oklch(0.205 0.01 95)", codeBorder: "oklch(0.31 0.014 95)" } },
}

export default function Root() {
  const locale = getI18n().locale
  const labels = translatedLabels()
  const pathname = useArdoPath()
  const reference = pathname.startsWith(`/${locale}/api-reference`)
  const news = pathname === `/${locale}/news` || pathname.startsWith(`/${locale}/news/`)
  return (
    <ArdoRoot
      labels={labels}
      components={reference ? { wrapper: LocalizedContent } : undefined}
      theme={theme}
      logo={logo}
      editLink={{
        pattern: ({ relativePath }) =>
          `https://github.com/sebastian-software/ardo/edit/main/docs/${relativePath.split("/").map(encodeURIComponent).join("/")}`,
        text: t`Edit this page on GitHub`,
      }}
      lastUpdated={{
        enabled: true,
        text: labels.page.lastUpdated,
      }}
    >
      <ArdoHeader
        searchPlaceholder={t`Search documentation...`}
        mobileMenuContent={
          news ? (
            <Suspense>
              <NewsNavigation />
            </Suspense>
          ) : undefined
        }
      >
        <ArdoNav>
          <ArdoNavLink to={`/${locale}/guide/getting-started`} activeMatch={`/${locale}/guide/`}>
            {t`Guide`}
          </ArdoNavLink>
          <ArdoNavLink to={`/${locale}/api-reference`}>{t`API reference`}</ArdoNavLink>
          <ArdoNavLink to={`/${locale}/news`}>{t`News`}</ArdoNavLink>
        </ArdoNav>
        <ArdoHeaderActions>
          <ArdoSocialLink href="https://github.com/sebastian-software/ardo" icon="github" />
        </ArdoHeaderActions>
      </ArdoHeader>

      {/* Sections come from the top-level route folders: guide, api-reference. */}
      <ArdoSidebar>
        <ArdoSidebarSection
          id="guide"
          label={t`Guide`}
          to={`/${locale}/guide/getting-started`}
          match={`/${locale}/guide`}
        >
          <ArdoGeneratedSidebar section="guide" />
        </ArdoSidebarSection>
        <ArdoSidebarSection
          id="api-reference"
          label={t`API reference`}
          to={`/${locale}/api-reference`}
          match={`/${locale}/api-reference`}
        >
          <ArdoGeneratedSidebar section="api-reference" />
        </ArdoSidebarSection>
      </ArdoSidebar>

      <ArdoFooter
        sponsor={{ text: "Sebastian Software", href: "https://oss.sebastian-software.com" }}
        message={
          <>
            <Trans>
              Code under the MIT License. Icons by <a href="https://streamlinehq.com">Streamline</a>
              . Logos belong to their projects.
            </Trans>
          </>
        }
        copyright={
          <>
            {t`© 2026 Sebastian Software GmbH, Mainz, Germany`} ·{" "}
            <a href="https://sebastian-software.com/imprint">{t`Imprint`}</a> ·{" "}
            <a href="https://sebastian-software.com/privacy-policy">{t`Privacy`}</a>
          </>
        }
      />
    </ArdoRoot>
  )
}
