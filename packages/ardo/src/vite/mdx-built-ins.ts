import { builtInMdxNames } from "../mdx/built-in-names"

/** Local name of a built-in MDX component that a route imports from `ardo/ui`. */
function builtInBinding(name: string): string {
  return `_ardoMdx_${name}`
}

/** Names the code this module adds to a route declares. */
export const builtInBindings = [
  "_ardoUseMDXComponents",
  "_ardoMdxBuiltIns",
  ...builtInMdxNames.map((name) => builtInBinding(name)),
]

// `useArdoRouteMDXComponents` already provides `CodeBlock` with the Markdown elements: code
// fences render through it on nearly every page, and one shared import beats one per route.
const builtInNames = new Set<string>(builtInMdxNames.filter((name) => name !== "CodeBlock"))

/** The built-ins Ferromark's checks name, sorted, with `Image` when the page has an image. */
function referencedBuiltIns(code: string, images: boolean): string[] {
  const referenced = new Set<string>(images ? ["Image"] : [])
  for (const [, id = ""] of code.matchAll(/throw _ardoMissingMdxReference\("([\w.]+)", /gu)) {
    const name = id.split(".")[0] ?? ""
    if (builtInNames.has(name)) referenced.add(name)
  }
  return [...referenced].sort()
}

const PROVIDER_IMPORT = 'import {useMDXComponents as _provideComponents} from "ardo/mdx-provider";'

/**
 * Give the page only the built-in MDX components it references, and Ardo's image component when
 * it has an image. Ferromark's provider import becomes a local `_provideComponents` that passes
 * them to `useArdoRouteMDXComponents`, so a page without tabs, icons, or a compare slider doesn't
 * load their code. Ferromark checks every component the document leaves unresolved, so those
 * checks name the built-ins it can use. The replacement stays on the import's line and the
 * imports are hoisted, so the source map holds.
 */
export function provideReferencedBuiltIns(code: string): string {
  const [firstLine = "", ...rest] = code.split("\n")
  if (firstLine !== PROVIDER_IMPORT) return code
  // Markdown images render through `_components.img`, which Ferromark resolves without a check.
  const images = /<_components\.img[\s/>]/u.test(code)
  const names = referencedBuiltIns(code, images)
  // A page without built-ins, the common case, calls the route hook directly: a wrapper in each
  // of a site's routes adds up.
  if (names.length === 0) {
    return [
      'import { useArdoRouteMDXComponents as _provideComponents } from "ardo/mdx-provider";',
      ...rest,
    ].join("\n")
  }
  const provider = `import { useArdoRouteMDXComponents as _ardoUseMDXComponents } from "ardo/mdx-provider"; function _provideComponents() { return _ardoUseMDXComponents(_ardoMdxBuiltIns); }`
  const imports = `import { ${names.map((name) => `Ardo${name} as ${builtInBinding(name)}`).join(", ")} } from "ardo/ui";\n`
  const entries = [
    ...names.map((name) => `${name}: ${builtInBinding(name)}`),
    ...(images ? [`img: ${builtInBinding("Image")}`] : []),
  ].join(", ")
  const builtIns = `const _ardoMdxBuiltIns = { ${entries} };\n`
  return `${[provider, ...rest].join("\n")}\n${imports}${builtIns}`
}
