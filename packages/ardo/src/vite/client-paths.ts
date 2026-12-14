/** Emit mirrored locale trees once, preserving route order even when some locales differ. */
export function serializeClientPaths(paths: string[]): string {
  const literal = JSON.stringify(paths)
  const prefixes = [...new Set(paths.map((path) => path.split("/", 2).join("/")))]
  const size = paths.length / prefixes.length
  if (prefixes.length < 2 || !Number.isInteger(size) || size < 2) return literal

  const suffixes = paths.slice(0, size).map((path) => path.slice(prefixes[0].length))
  // Check the whole sequence. Even a single extra page or a different sort order
  // needs the original array so links agree with the server.
  const mirrored = paths.every(
    (path, index) => path === prefixes[Math.floor(index / size)] + suffixes[index % size]
  )
  if (!mirrored) return literal
  const compact = `${JSON.stringify(prefixes)}.flatMap(prefix => ${JSON.stringify(suffixes)}.map(path => prefix + path))`
  return compact.length < literal.length ? compact : literal
}
