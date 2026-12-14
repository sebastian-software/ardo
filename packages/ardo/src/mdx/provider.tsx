import { use } from "react"

import { suggestOptionName } from "../config/option-keys"

import type { builtInMdxNames } from "./built-in-names"
import { ArdoMDXComponentsContext, type ArdoMDXComponents } from "./components-context"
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
  (typeof builtInMdxNames)[number] | "wrapper" | "a" | "li" | "table" | "img",
  unknown
>

export function useMDXComponents(): ArdoMDXComponents {
  return { ...builtIns, ...use(ArdoMDXComponentsContext) }
}

/** Ferromark calls this during render when neither its authored bindings nor the provider resolve a tag. */
export function missingMdxReference(
  id: string,
  component: boolean,
  components: ArdoMDXComponents
): Error {
  const suggestion = suggestOptionName(id, Object.keys(components))
  const hint = suggestion == null ? "" : ` Did you mean ${JSON.stringify(suggestion)}?`
  return new Error(
    `Expected ${component ? "component" : "object"} \`${id}\` to be defined: import it or add it to the components map in app/root.tsx.${hint}`
  )
}
