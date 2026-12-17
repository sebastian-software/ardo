import { createHash } from "node:crypto"
import { createReadStream, type Stats } from "node:fs"
import { lstat, readFile, readdir, realpath } from "node:fs/promises"
import path from "node:path"

export function isMissing(error: unknown): boolean {
  return error != null && typeof error === "object" && "code" in error && error.code === "ENOENT"
}

export async function statIfPresent(file: string): Promise<Stats | undefined> {
  try {
    return await lstat(file)
  } catch (error) {
    if (!isMissing(error)) throw error
  }
}

/** Resolve even a path whose last components do not exist, while following existing aliases. */
async function physicalPath(file: string): Promise<string> {
  try {
    return await realpath(file)
  } catch (error) {
    if (!isMissing(error) || (await statIfPresent(file)) != null) throw error
    return path.join(await physicalPath(path.dirname(file)), path.basename(file))
  }
}

function contains(parent: string, child: string): boolean {
  const relative = path.relative(parent, child)
  return relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative)
}

export function overlaps(first: string, second: string): boolean {
  return contains(first, second) || contains(second, first)
}

export async function assertSeparateSnapshotDirectory(
  snapshots: string,
  directories: readonly string[]
): Promise<string> {
  const physical = await physicalPath(snapshots)
  for (const directory of directories) {
    if (overlaps(directory, snapshots) || overlaps(await physicalPath(directory), physical)) {
      throw new Error(`The snapshots directory must be separate from ${directory}.`)
    }
  }
  return physical
}

export function isSafeRelativeName(name: unknown): name is string {
  return (
    typeof name === "string" &&
    !/[\\:\p{Cc}]/u.test(name) &&
    name
      .split("/")
      .every(
        (part) =>
          part !== "" &&
          part !== "." &&
          part !== ".." &&
          (process.platform !== "win32" || !/[. ]$/u.test(part))
      )
  )
}

export async function safeStat(directory: string, name: string): Promise<Stats | undefined> {
  if (!isSafeRelativeName(name)) throw new Error(`Unsafe snapshot path ${JSON.stringify(name)}.`)
  const parts = name.split("/")
  let entry: Stats | undefined
  for (const [index, part] of parts.entries()) {
    directory = path.join(directory, part)
    entry = await statIfPresent(directory)
    if (entry == null) return
    if (!entry.isDirectory() && !(index === parts.length - 1 && entry.isFile())) {
      throw new Error(`Expected only regular files and directories at ${directory}.`)
    }
  }
  return entry
}

export async function listTree(directory: string, name: string): Promise<string[]> {
  const entry = await safeStat(directory, name)
  if (entry?.isDirectory()) {
    const children = await readdir(path.join(directory, name))
    const files: string[] = []
    for (const child of children) files.push(...(await listTree(directory, `${name}/${child}`)))
    return files
  }
  if (entry?.isFile()) return [name]
  throw new Error(`Missing snapshot file ${path.join(directory, name)}.`)
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value != null && typeof value === "object" && !Array.isArray(value)
}

function record(value: unknown, file: string): Record<string, unknown> {
  if (!isRecord(value)) throw new Error(`Expected a JSON object in ${file}.`)
  return value
}

export async function readObject(
  directory: string,
  name: string
): Promise<Record<string, unknown> | undefined> {
  const entry = await safeStat(directory, name)
  if (entry == null) return
  const file = path.join(directory, name)
  if (!entry.isFile()) throw new Error(`Expected a file at ${file}.`)
  return record(JSON.parse(await readFile(file, "utf8")), file)
}

export function readAssets(value: unknown): string[] {
  if (value === undefined) return []
  if (!Array.isArray(value) || !value.every((item) => isSafeRelativeName(item))) {
    throw new Error("Invalid shared asset paths in snapshot metadata.")
  }
  return value
}

export async function checksum(file: string): Promise<string> {
  const hash = createHash("sha256")
  for await (const chunk of createReadStream(file)) hash.update(chunk)
  return hash.digest("hex")
}
