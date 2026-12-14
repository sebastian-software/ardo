import { expect, it } from "vitest"

import { serializeClientPaths } from "./client-paths"

it("emits the same path list in route order for mirrored sections", async () => {
  const suffixes = ["", "/guide", "/guide/one.page", "/guide/two", "/guide/über"]
  const paths = ["/fr", "/en", "/de", "/es"].flatMap((prefix) =>
    suffixes.map((path) => prefix + path)
  )
  const source = serializeClientPaths(paths)
  expect(source.length).toBeLessThan(JSON.stringify(paths).length)
  const url = `data:text/javascript,${encodeURIComponent(`export default ${source}`)}`
  const module = await import(/* @vite-ignore */ url)
  expect(module.default).toStrictEqual(paths)
})

it("keeps irregular, differently ordered and empty route lists literal", () => {
  for (const paths of [
    [],
    ["/", "/fr", "/fr/x"],
    ["/fr", "/en", "/fr/x", "/en/x"],
    ["/en", "/en/a", "/de", "/de/b"],
  ]) {
    expect(serializeClientPaths(paths)).toBe(JSON.stringify(paths))
  }
})
