import { use } from "react"

import type { builtInMdxNames } from "./built-in-names"
import { ArdoMDXComponentsContext, type ArdoMDXComponents } from "./components-context"
import { markdownHeading } from "./MarkdownHeading"
import { MarkdownListItem } from "./MarkdownListItem"
import { SmartLink } from "./SmartLink"

import { ArdoAccordion, ArdoAccordionGroup } from "../ui/components/Accordion"
import { ArdoBadge } from "../ui/components/Badge"
import { ArdoBanner } from "../ui/components/Banner"
import { ArdoCard, ArdoCardGroup } from "../ui/components/Card"
import { ArdoCodeBlock, ArdoCodeGroup } from "../ui/components/CodeBlock"
import { ArdoCompareSlider } from "../ui/components/CompareSlider"
import { ArdoDanger, ArdoInfo, ArdoNote, ArdoTip, ArdoWarning } from "../ui/components/Container"
import { ArdoContentTable } from "../ui/components/ContentTable"
import { ArdoEmbed } from "../ui/components/Embed"
import { ArdoFileTree } from "../ui/components/FileTree"
import { ArdoIcon } from "../ui/components/Icon"
import { ArdoPackageManagers } from "../ui/components/PackageManagers"
import { ArdoSteps } from "../ui/components/Steps"
import { ArdoTab, ArdoTabList, ArdoTabPanel, ArdoTabPanels, ArdoTabs } from "../ui/components/Tabs"
import { ArdoImage } from "../ui/PostImage"
import { ArdoMarkdownContent } from "../ui/PostContent"

/**
 * Provides MDX components for rendering documentation content.
 * Used by generated Ferromark route modules to resolve Markdown components.
 */
export type { ArdoMDXComponents } from "./components-context"

const builtIns = {
  // Wrapper for the entire MDX content - renders content + TOC via DocContent.
  // Generated route modules wrap this with ArdoPageDataProvider, which makes
  // frontmatter and the outline available throughout the page content.
  wrapper: ArdoMarkdownContent,

  // MDX element overrides — styled via tag selectors in content.css.ts
  a: SmartLink,
  h2: markdownHeading("h2"),
  h3: markdownHeading("h3"),
  h4: markdownHeading("h4"),
  li: MarkdownListItem,
  table: ArdoContentTable,
  img: ArdoImage,
  Image: ArdoImage,

  // Custom Ardo components available in MDX (mapped as short names)
  Accordion: ArdoAccordion,
  AccordionGroup: ArdoAccordionGroup,
  Badge: ArdoBadge,
  Banner: ArdoBanner,
  Card: ArdoCard,
  CardGroup: ArdoCardGroup,
  Icon: ArdoIcon,
  Tip: ArdoTip,
  Warning: ArdoWarning,
  Danger: ArdoDanger,
  Info: ArdoInfo,
  Note: ArdoNote,
  Steps: ArdoSteps,
  Tabs: ArdoTabs,
  TabList: ArdoTabList,
  Tab: ArdoTab,
  TabPanel: ArdoTabPanel,
  TabPanels: ArdoTabPanels,
  CodeBlock: ArdoCodeBlock,
  CodeGroup: ArdoCodeGroup,
  CompareSlider: ArdoCompareSlider,
  Embed: ArdoEmbed,
  FileTree: ArdoFileTree,
  PackageManagers: ArdoPackageManagers,
} satisfies Record<
  (typeof builtInMdxNames)[number] | "wrapper" | "a" | "h2" | "h3" | "h4" | "li" | "table" | "img",
  unknown
>

export function useMDXComponents(): ArdoMDXComponents {
  return { ...builtIns, ...use(ArdoMDXComponentsContext) }
}

export { missingMdxReference } from "./missing-reference"
