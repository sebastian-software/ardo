import type Sharp from "sharp"

let loading: Promise<typeof Sharp> | undefined

/**
 * Loads sharp on first use. It pulls in libvips, so a site that never
 * prepares an image doesn't pay for it when Ardo starts.
 */
export function loadSharp(): Promise<typeof Sharp> {
  loading ??= import("sharp").then(
    (module) => module.default,
    (error: unknown) => {
      loading = undefined
      throw new Error(
        `[ardo] Image processing needs the "sharp" package, which could not be loaded: ${error instanceof Error ? error.message : String(error)}`,
        { cause: error }
      )
    }
  )
  return loading
}
