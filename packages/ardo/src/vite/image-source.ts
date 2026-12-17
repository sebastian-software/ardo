import fs from "node:fs/promises"
import path from "node:path"
import type { ImageRendition, PostImage, PostImageInput } from "../images/types"

type LocalImageInput = {
  image: { src: string }
  sourceFile: string
  publicDir?: string
  contentRoot?: string
  root: string
}

export async function resolveLocalImageFile(input: LocalImageInput): Promise<string> {
  const { src } = input.image
  const isPublic = src.startsWith("/")
  const relative = decodeURIComponent(isPublic ? src.slice(1) : src)
  if (
    relative === "" ||
    /^[a-z][\d+.a-z-]*:/iu.test(relative) ||
    path.isAbsolute(relative) ||
    /[?#\\\p{Cc}]/u.test(relative)
  ) {
    throw new Error(`[ardo] Expected a local image path or an HTTP URL: ${JSON.stringify(src)}`)
  }
  const publicDir = input.publicDir ?? path.join(input.root, "public")
  if (isPublic && publicDir === "")
    throw new Error(`[ardo] Cannot resolve ${JSON.stringify(src)} because publicDir is disabled.`)
  const directory = isPublic ? publicDir : path.dirname(input.sourceFile)
  const roots = isPublic
    ? [publicDir]
    : [input.root, ...(input.contentRoot == null ? [] : [input.contentRoot])]
  const file = await fs.realpath(path.resolve(directory, relative))
  const allowed = await Promise.all(roots.map((root) => fs.realpath(root)))
  if (
    !allowed.some((root) => {
      const fromRoot = path.relative(root, file)
      return (
        fromRoot !== "" &&
        fromRoot !== ".." &&
        !fromRoot.startsWith(`..${path.sep}`) &&
        !path.isAbsolute(fromRoot)
      )
    })
  ) {
    throw new Error(
      `[ardo] Image ${JSON.stringify(src)} in ${input.sourceFile} is outside the configured image roots.`
    )
  }
  return file
}

/** Whether a resolved image file lies inside the public directory, which is served as-is. */
export async function isPublicImageFile(
  file: string,
  input: Pick<LocalImageInput, "publicDir" | "root">
): Promise<boolean> {
  const publicDir = input.publicDir ?? path.join(input.root, "public")
  if (publicDir === "") return false
  let root: string
  try {
    root = await fs.realpath(publicDir)
  } catch {
    return false
  }
  const fromRoot = path.relative(root, file)
  return (
    fromRoot !== "" &&
    fromRoot !== ".." &&
    !fromRoot.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(fromRoot)
  )
}

/** URL suffixes are kept for delivery and left out of filesystem paths. */
export function splitImageUrl(url: string): { pathname: string; suffix: string } {
  const index = url.search(/[?#]/u)
  return index === -1
    ? { pathname: url, suffix: "" }
    : { pathname: url.slice(0, index), suffix: url.slice(index) }
}

export function originalPostImage(
  context: { image: PostImageInput; preset: PostImage["preset"] },
  rendition: ImageRendition
): PostImage {
  return {
    alt: context.image.alt,
    caption: context.image.caption,
    preset: context.preset,
    families: [{ composition: "original", renditions: [rendition] }],
  }
}

/** Apply the authored query and fragment to an unchanged provider image. */
export function withImageUrlSuffix(url: string, suffix: string): string {
  if (suffix === "") return url
  const hash = url.indexOf("#")
  const base = hash === -1 ? url : url.slice(0, hash)
  const authoredHash = suffix.indexOf("#")
  const query = authoredHash === -1 ? suffix : suffix.slice(0, authoredHash)
  const fragment =
    authoredHash === -1 ? (hash === -1 ? "" : url.slice(hash)) : suffix.slice(authoredHash)
  return base + (base.includes("?") && query !== "" ? `&${query.slice(1)}` : query) + fragment
}
