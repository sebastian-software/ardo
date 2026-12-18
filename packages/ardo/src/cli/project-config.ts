import { createHash } from "node:crypto"
import { mkdir, readFile, realpath, stat, writeFile } from "node:fs/promises"
import path from "node:path"
import { pathToFileURL } from "node:url"

export const VITE_CONFIG_NAMES = [
  "vite.config.js",
  "vite.config.mjs",
  "vite.config.ts",
  "vite.config.cjs",
  "vite.config.mts",
  "vite.config.cts",
] as const

export const ARDO_CONFIG_NAMES = [
  "ardo.config.ts",
  "ardo.config.js",
  "ardo.config.mjs",
  "ardo.config.mts",
  "ardo.config.cjs",
  "ardo.config.cts",
] as const

/** Replace the loader's deep-import suggestion when an old config still imports Vite directly. */
export function configLoadError(error: unknown): unknown {
  if (
    error instanceof Error &&
    /^(?:Cannot find (?:package|module)|Could not resolve) ["']vite["']/u.test(error.message)
  ) {
    return new Error('Cannot load the project config. Import defineConfig from "ardo/vite".', {
      cause: error,
    })
  }
  return error
}

type ProjectConfigIdentity = {
  root: string
  ardoConfigPath: string | undefined
  viteConfigPath: string | undefined
  ardoViteEntry: string
}

/**
 * Prepare a watched Vite config wrapper for the selected Ardo project root.
 * Vite watches edits to imported config files; restart Ardo after adding or removing one so the
 * wrapper can update its static imports.
 */
export async function prepareProjectConfig(
  root: string,
  explicitVitePath?: string
): Promise<string> {
  const projectRoot = path.resolve(root)
  await assertProjectRoot(projectRoot)
  const ardoConfigPath = await findProjectConfig(projectRoot, ARDO_CONFIG_NAMES)
  const viteConfigPath =
    explicitVitePath === undefined
      ? await findProjectConfig(projectRoot, VITE_CONFIG_NAMES)
      : await resolveExplicitViteConfig(projectRoot, explicitVitePath)
  const ardoViteEntry = import.meta.resolve("ardo/vite")
  const identity = { root: projectRoot, ardoConfigPath, viteConfigPath, ardoViteEntry }
  const wrapperPath = getWrapperPath(identity)
  const wrapperContents = createWrapperContents(identity)

  await mkdir(path.dirname(wrapperPath), { recursive: true })
  if (!(await fileContains(wrapperPath, wrapperContents))) {
    await writeFile(wrapperPath, wrapperContents, "utf8")
  }
  return wrapperPath
}

/**
 * Check the project root before Ardo writes its config wrapper there, so a mistyped folder fails
 * with a message instead of a stray `node_modules` folder and a raw ENOENT.
 */
export async function assertProjectRoot(root: string): Promise<void> {
  const advice = "Run ardo inside your docs package or pass its folder."
  const problem = await rootProblem(root)
  if (problem != null) throw new Error(`No Ardo project at ${root} (${problem}). ${advice}`)
  // Vite resolves the root through symlinks, and so does the package name search after it.
  if ((await findNamedPackage(await realpath(root))) == null) {
    throw new Error(
      `Add a "name" field to ${path.join(root, "package.json")}. Ardo's styles are scoped by the package name.`
    )
  }
}

async function rootProblem(root: string): Promise<string | undefined> {
  try {
    const rootStats = await stat(root)
    if (!rootStats.isDirectory()) return "not a folder"
  } catch (error) {
    if (isMissingPath(error)) return "the folder does not exist"
    throw error
  }
  return (await isFile(path.join(root, "package.json"))) ? undefined : "no package.json"
}

/** Vanilla Extract scopes styles by the closest package.json with a name, so search like it does. */
async function findNamedPackage(directory: string): Promise<string | undefined> {
  for (let current = directory; ; current = path.dirname(current)) {
    const manifest = path.join(current, "package.json")
    const named =
      (await isFile(manifest)) &&
      readPackageName(manifest, await readFile(manifest, "utf8")) != null
    if (named) {
      return manifest
    }
    if (path.dirname(current) === current) return undefined
  }
}

function readPackageName(file: string, contents: string): string | undefined {
  let manifest: unknown
  try {
    manifest = JSON.parse(contents)
  } catch (error) {
    throw new Error(
      `Cannot read ${file}: ${error instanceof Error ? error.message : String(error)}`,
      {
        cause: error,
      }
    )
  }
  if (typeof manifest !== "object" || manifest === null || !("name" in manifest)) return undefined
  return typeof manifest.name === "string" && manifest.name !== "" ? manifest.name : undefined
}

/** The first config file in `names` that exists directly under `root`. */
export async function findProjectConfig(
  root: string,
  names: readonly string[]
): Promise<string | undefined> {
  for (const name of names) {
    const candidate = path.join(root, name)
    if (await isFile(candidate)) return candidate
  }
  return undefined
}

async function resolveExplicitViteConfig(root: string, configPath: string): Promise<string> {
  const resolvedPath = path.resolve(root, configPath)
  if (!(await isFile(resolvedPath))) {
    throw new Error(`[ardo] Vite config file not found: ${resolvedPath}`)
  }
  return resolvedPath
}

async function isFile(filePath: string): Promise<boolean> {
  try {
    const fileStats = await stat(filePath)
    return fileStats.isFile()
  } catch (error) {
    if (isMissingPath(error)) return false
    throw error
  }
}

async function fileContains(filePath: string, expectedContents: string): Promise<boolean> {
  try {
    return (await readFile(filePath, "utf8")) === expectedContents
  } catch (error) {
    if (isMissingPath(error)) return false
    throw error
  }
}

function isMissingPath(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT"
}

function getWrapperPath(identity: ProjectConfigIdentity): string {
  const hash = createHash("sha256").update(JSON.stringify(identity)).digest("hex").slice(0, 12)
  return path.join(identity.root, "node_modules", ".ardo", `vite-${hash}.config.mjs`)
}

function createWrapperContents(identity: ProjectConfigIdentity): string {
  return [
    `const ardoViteEntry = ${JSON.stringify(identity.ardoViteEntry)};`,
    "const { createArdoProjectViteConfig } = await import(ardoViteEntry);",
    createConfigImport("ardoConfig", identity.ardoConfigPath),
    createConfigImport("viteConfig", identity.viteConfigPath),
    `export default createArdoProjectViteConfig(${JSON.stringify(identity.root)}, { ardoConfig, viteConfig, sources: ${JSON.stringify({ ardoConfigPath: identity.ardoConfigPath, viteConfigPath: identity.viteConfigPath })} });`,
    "",
  ].join("\n")
}

function createConfigImport(name: string, configPath: string | undefined): string {
  if (configPath === undefined) return `const ${name} = undefined;`
  return [
    `import * as ${name}Module from ${JSON.stringify(pathToFileURL(configPath).href)};`,
    `const ${name} = ${name}Module.default;`,
  ].join("\n")
}
