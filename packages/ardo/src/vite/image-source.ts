import fs from "node:fs/promises"
import path from "node:path"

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
