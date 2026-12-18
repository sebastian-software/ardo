import { text } from "../i18n/messages"
import { t } from "@palamedes/core/macro"
import { getI18n } from "@palamedes/runtime"
import { Trans } from "@palamedes/react/macro"
import codeBlock480 from "../assets/home/code-block-480.webp"
import codeBlock940 from "../assets/home/code-block-940.webp"
import guidePage640 from "../assets/home/guide-page-640.webp"
import guidePage960 from "../assets/home/guide-page-960.webp"
import guidePage1280 from "../assets/home/guide-page-1280.webp"
import guidePage1600 from "../assets/home/guide-page-1600.webp"
import mascot from "../assets/mascot.webp"
import { ArrowDownRight, ArrowRight, Footprints } from "./doodles"
import * as styles from "./home.css"
import { type MarkName, ToolMark } from "./logos"
import { formatCount, NPM_PACKAGE_URL, type NpmFacts } from "./npm-facts"

const GITHUB_URL = "https://github.com/sebastian-software/ardo"

// The teaser screenshots in the widths a phone or a desktop needs. The guide page is the largest
// element of the first screen on a desktop, so it loads first; the code block sits further down
// and loads lazily.
const guidePageSrcSet = `${guidePage640} 640w, ${guidePage960} 960w, ${guidePage1280} 1280w, ${guidePage1600} 1600w`
const codeBlockSrcSet = `${codeBlock480} 480w, ${codeBlock940} 940w`
// The rendered widths, from home.css.ts. `wrap` pads 16px a side up to 768px and 24px above, and
// the guide page stops at 920px. The code block spans the column up to 760px; above that it
// takes 39% of the teaser, which `wrap` caps at 87rem (1440px) including its padding.
const guidePageSizes =
  "(max-width: 768px) calc(100vw - 32px), (max-width: 968px) calc(100vw - 48px), 920px"
const codeBlockSizes = "(max-width: 760px) calc(100vw - 32px), (max-width: 1440px) 39vw, 562px"

function NpmLabel({ facts }: { facts: NpmFacts | null }) {
  if (facts === null) {
    return (
      <a className={styles.facts} href={NPM_PACKAGE_URL}>
        <ToolMark name="npm" size={22} />
        <span className={styles.mono}>{text("ardo on npm")}</span>
        <span className={styles.factSeparator} />
        <span>MIT</span>
      </a>
    )
  }

  const downloads = formatCount(facts.lastMonth, getI18n().locale)
  return (
    <a className={styles.facts} href={NPM_PACKAGE_URL}>
      <ToolMark name="npm" size={22} />
      <span className={styles.mono}>ardo {facts.version}</span>
      <span className={`${styles.factSeparator} ${styles.hideSmall}`} />
      <span className={styles.factGroup}>
        <span>{t`${downloads} downloads last month`}</span>
        <span className={styles.factSeparator} />
        <span>MIT</span>
      </span>
    </a>
  )
}

export function Hero({ facts }: { facts: NpmFacts | null }) {
  return (
    <section className={`${styles.wrap} ${styles.hero}`}>
      <div className={styles.heroText}>
        <span className={`${styles.sticky} ${styles.eyebrow}`}>
          {text("Open source · for React projects")}{" "}
        </span>
        <h1 className={styles.h1}>
          <Trans>
            React docs, baked into <mark>plain HTML</mark>.
          </Trans>
        </h1>
        <p className={`${styles.lead} ${styles.heroLead}`}>
          {text(
            "Ardo is a static site generator for React projects. Guides in Markdown and MDX, an API reference read from your TypeScript, and search, all prerendered at build time by native engines."
          )}{" "}
        </p>
        <div className={styles.buttonRow}>
          <a className={`${styles.button} ${styles.buttonPrimary}`} href="#setup">
            {text("Get started")}{" "}
          </a>
          <a className={styles.button} href={GITHUB_URL}>
            {text("View on GitHub")}{" "}
          </a>
        </div>
        <div className={styles.factsRow}>
          <NpmLabel facts={facts} />
          <p className={`${styles.handGray} ${styles.hideSmall}`}>
            {text("← fresh from npm at every build")}{" "}
          </p>
        </div>
      </div>
      <div className={styles.heroArt}>
        <div className={`${styles.bubble} ${styles.heroBubble}`}>
          {text("Psst… a joy to write, a treat to read.")}{" "}
        </div>
        <img
          className={`${styles.heroOwl} ${styles.bobbing}`}
          src={mascot}
          alt=""
          width={720}
          height={747}
        />
        <Footprints className={`${styles.hideSmall} ${styles.heroFeet}`} />
      </div>
    </section>
  )
}

const TOOLS: { mark: MarkName; label: string }[] = [
  { mark: "vite", label: "Vite" },
  { mark: "typescript", label: "TypeScript 7" },
  { mark: "oxc", label: "Oxc" },
  { mark: "ferromark", label: "Ferromark" },
  { mark: "ferriki", label: "Ferriki" },
]

export function ToolStrip() {
  return (
    <div className={styles.wrap}>
      <div className={styles.toolStrip}>
        <span className={styles.handNote}>{text("in good company:")}</span>
        {TOOLS.map((item) => (
          <span key={item.mark} className={styles.tool}>
            <ToolMark name={item.mark} />
            {item.label}
          </span>
        ))}
      </div>
    </div>
  )
}

export function Teaser() {
  return (
    <section className={`${styles.wrap} ${styles.teaser}`}>
      <div className={`${styles.paper} ${styles.teaserMain}`}>
        <span className={`${styles.tape} ${styles.tapeLeft}`} />
        <span className={`${styles.tape} ${styles.tapeGreen} ${styles.tapeRight}`} />
        <div className={`${styles.tornBottom} ${styles.teaserMainFrame}`}>
          <img
            className={styles.shotCover}
            src={guidePage1600}
            srcSet={guidePageSrcSet}
            sizes={guidePageSizes}
            fetchPriority="high"
            alt={text(
              "The top of an Ardo guide page: section rail, sidebar, title and table of contents"
            )}
            width={1600}
            height={689}
          />
        </div>
      </div>
      <div className={`${styles.paper} ${styles.teaserSecond}`}>
        <span className={`${styles.tape} ${styles.tapeCenter}`} />
        <div className={`${styles.tornBoth} ${styles.teaserSecondFrame}`}>
          <img
            className={styles.shotCover}
            src={codeBlock940}
            srcSet={codeBlockSrcSet}
            sizes={codeBlockSizes}
            loading="lazy"
            decoding="async"
            alt={text(
              "Ardo's current API documentation guide, showing a typed configuration with its required tsconfig"
            )}
            width={940}
            height={528}
          />
        </div>
      </div>
      <div className={styles.teaserNoteTop}>
        <p className={styles.handNote}>{text("your folders become this rail")}</p>
        <ArrowDownRight className={styles.railArrow} />
      </div>
      <div className={styles.teaserNoteRight}>
        <p className={styles.handNote}>{text("highlighted at build time")}</p>
        <ArrowRight />
      </div>
    </section>
  )
}
