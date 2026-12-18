import { use } from "react"

import type { builtInMdxNames } from "./built-in-names"
import { ArdoMDXComponentsContext, type ArdoMDXComponents } from "./components-context"
import { markdownElements } from "./markdown-elements"

import { ArdoAccordion, ArdoAccordionGroup } from "../ui/components/Accordion"
import { ArdoBadge } from "../ui/components/Badge"
import { ArdoBanner } from "../ui/components/Banner"
import { ArdoCard, ArdoCardGroup } from "../ui/components/Card"
import { ArdoCodeBlock, ArdoCodeGroup } from "../ui/components/CodeBlock"
import { ArdoCompareSlider } from "../ui/components/CompareSlider"
import { ArdoDanger, ArdoInfo, ArdoNote, ArdoTip, ArdoWarning } from "../ui/components/Container"
import { ArdoEmbed } from "../ui/components/Embed"
import { ArdoFileTree } from "../ui/components/FileTree"
import { ArdoIcon } from "../ui/components/Icon"
import { ArdoPackageManagers } from "../ui/components/PackageManagers"
import { ArdoSteps } from "../ui/components/Steps"
import { ArdoTab, ArdoTabList, ArdoTabPanel, ArdoTabPanels, ArdoTabs } from "../ui/components/Tabs"
import { ArdoImage } from "../ui/PostImage"

/**
 * Provides MDX components for rendering documentation content.
 * Used by generated Ferromark route modules to resolve Markdown components.
 */
export type { ArdoMDXComponents } from "./components-context"

// Custom Ardo components available in MDX (mapped as short names). A generated route module
// imports only the ones its page references and passes them to `useArdoRouteMDXComponents`,
// so a page that uses none of them doesn't load them.
const authoringComponents = {
  Accordion: ArdoAccordion,
  AccordionGroup: ArdoAccordionGroup,
  Badge: ArdoBadge,
  Banner: ArdoBanner,
  Card: ArdoCard,
  CardGroup: ArdoCardGroup,
  Icon: ArdoIcon,
  Image: ArdoImage,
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
} satisfies Record<(typeof builtInMdxNames)[number], unknown>

/**
 * Every Markdown element override and built-in MDX component, then the site's components from
 * `ArdoRoot`. Generated routes call `useArdoRouteMDXComponents` instead, which loads only the
 * built-ins a page references.
 */
export function useMDXComponents(): ArdoMDXComponents {
  return {
    ...markdownElements,
    img: ArdoImage,
    ...authoringComponents,
    ...use(ArdoMDXComponentsContext),
  }
}

/**
 * The components of one generated route: Ardo's Markdown element overrides, the built-in MDX
 * components and the `img` override the page references, then the site's components from
 * `ArdoRoot`, which replace either. Ardo's Markdown compiler passes the built-ins, and omits them
 * for a page that uses none; call `useMDXComponents` elsewhere.
 */
export function useArdoRouteMDXComponents(builtIns: ArdoMDXComponents = {}): ArdoMDXComponents {
  return { ...markdownElements, ...builtIns, ...use(ArdoMDXComponentsContext) }
}

export { missingMdxReference } from "./missing-reference"
