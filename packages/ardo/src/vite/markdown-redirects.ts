import type { ResolvedConfig } from "../config/types"
import type { BuildOutputAsset, BuildRedirect } from "./build-outputs"
import type { RouteManifestEntry } from "./route-manifest"
import {
  createPageMarkdownLookup,
  hasPageMarkdownFiles,
  toPageMarkdownFileName,
  toPageMarkdownPath,
} from "./llms-pages"

type MarkdownRedirectInput = {
  entries: RouteManifestEntry[]
  config: ResolvedConfig
  assets: BuildOutputAsset[]
  sourcePath: (from: string) => string
}

/**
 * Hosts with redirect support send the original Markdown URL to the destination.
 * A plain static host serves a copy, so clients receive Markdown on either host.
 */
export function createMarkdownRedirects(
  redirects: BuildRedirect[],
  { entries, config, assets, sourcePath }: MarkdownRedirectInput
): Array<{ asset: BuildOutputAsset; redirect: BuildRedirect }> {
  if (!hasPageMarkdownFiles(config)) return []
  const { deploymentBase } = config
  const resolveTarget = createMarkdownRedirectResolver(redirects, { entries, config, sourcePath })
  const files = new Map(assets.map(({ fileName, source }) => [fileName, source]))
  return redirects.flatMap(({ from, to }) => {
    const target = resolveTarget(to)
    if (target == null) return []
    const source = files.get(target.path.slice(deploymentBase.length))
    if (source == null) return []
    return redirectSourceSpellings(from, sourcePath(from)).flatMap((spelling) => {
      const fileName = toPageMarkdownFileName(spelling, deploymentBase)
      if (files.has(fileName)) return []
      files.set(fileName, source)
      return [
        {
          asset: { fileName, source },
          redirect: {
            from: toPageMarkdownPath(spelling),
            to: target.path + target.suffix,
            force: true,
          },
        },
      ]
    })
  })
}

function redirectSourceSpellings(from: string, source: string): string[] {
  // Authors can append .md to either spelling of a directory URL.
  return from.endsWith("/") && !source.endsWith("/") ? [source, `${source}/`] : [source]
}

function createMarkdownRedirectResolver(
  redirects: BuildRedirect[],
  { entries, config, sourcePath }: Omit<MarkdownRedirectInput, "assets">
) {
  const origin = new URL(config.siteUrl || "https://ardo.invalid").origin
  const findMarkdown = createPageMarkdownLookup(entries, config)
  const key = (publicPath: string) => new URL(publicPath, origin).pathname.replace(/\/+$/u, "")
  const targets = new Map(redirects.map(({ from, to }) => [key(sourcePath(from)), to]))
  return (to: string) =>
    resolveMarkdownRedirect(to, {
      origin,
      findMarkdown,
      findRedirect: (pathname) => targets.get(key(pathname)),
    })
}

function resolveMarkdownRedirect(
  to: string,
  {
    origin,
    findMarkdown,
    findRedirect,
  }: {
    origin: string
    findMarkdown: (publicPath: string) => string | undefined
    findRedirect: (publicPath: string) => string | undefined
  }
): { path: string; suffix: string } | undefined {
  const visited = new Set<string>()
  let url = URL.parse(to, origin)
  let search = ""
  let hash = ""
  while (url != null && url.origin === origin && !visited.has(url.pathname)) {
    visited.add(url.pathname)
    search = url.search || search
    hash = url.hash || hash
    const markdownPath = findMarkdown(url.pathname)
    if (markdownPath != null) return { path: markdownPath, suffix: search + hash }
    const next = findRedirect(url.pathname)
    url = next == null ? null : URL.parse(next, origin)
  }
}
