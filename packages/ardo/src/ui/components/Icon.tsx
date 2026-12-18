import { type ComponentType, createElement, type ReactNode, type SVGAttributes } from "react"

import * as builtinIcons from "../content-icons"

type IconComponent = ComponentType<{ size?: number } & SVGAttributes<SVGSVGElement>>

export type ArdoIconProps = {
  /** Name of the registered icon */
  name: string
  /** Icon size */
  size?: number
} & SVGAttributes<SVGSVGElement>

// Core icons are available immediately; sites can add or override names. Registered icons live
// apart from the built-in map, so a site that only calls `registerIcons()` doesn't bundle the
// built-in set: only `ArdoIcon` and `getRegisteredIconNames()` read it.
const customIcons = new Map<string, IconComponent>()
const builtinIconMap: Readonly<Record<string, IconComponent>> = builtinIcons

function resolveIcon(name: string): IconComponent | undefined {
  return (
    customIcons.get(name) ??
    (Object.hasOwn(builtinIconMap, name) ? builtinIconMap[name] : undefined)
  )
}

/**
 * Add custom icons or override built-in names for the Icon component.
 * The 50 built-in Core icons are already registered.
 *
 * @example
 * ```tsx
 * // In your app's entry point or layout:
 * import { registerIcons } from "ardo/ui"
 * import { Github } from "ardo/icons"
 *
 * registerIcons({ Github })
 * ```
 */
export function registerIcons(icons: Record<string, IconComponent>): void {
  for (const [name, icon] of Object.entries(icons)) {
    customIcons.set(name, icon)
  }
}

/**
 * Get all registered icon names (useful for documentation).
 */
export function getRegisteredIconNames(): string[] {
  return [...new Set([...Object.keys(builtinIconMap), ...customIcons.keys()])]
}

/**
 * Renders a registered icon by name.
 * Built-in Core icons work immediately; register additional icons with `registerIcons()`.
 *
 * @example
 * ```tsx
 * // In MDX, the same component is available as <Icon />.
 * <ArdoIcon name="Zap" size={24} />
 * <ArdoIcon name="Rocket" className="text-brand" />
 * ```
 *
 * @see ardo/icons for the built-in Streamline Core components
 */
export function ArdoIcon({ name, ...props }: ArdoIconProps): ReactNode {
  const IconComp = resolveIcon(name)

  if (!IconComp) {
    console.warn(
      `[Ardo] Icon "${name}" not found. Use a built-in Core icon or register it with registerIcons().`
    )
    return null
  }

  return createElement(IconComp, props)
}
