import { expect, it } from "vitest"
import { matchesPath } from "./path-match"

it.each([
  ["/api", "/api/", true],
  ["/api/start", "/api", true],
  ["/api-reference", "/api", false],
  ["/x/api", "/api", false],
  ["/v1x2/api", "/v1.2", false],
  ["/v1.2/api", "/v1.2", true],
  ["/docs", "/", true],
  ["/docs", "", false],
] as const)("matches %s against the literal section %s", (path, prefix, expected) => {
  expect(matchesPath(path, prefix)).toBe(expected)
})

it("accepts predicates and repeats stateful expressions without mutating them", () => {
  const pattern = /^\/api/gu
  expect(matchesPath("/api", pattern)).toBe(true)
  expect(matchesPath("/api", pattern)).toBe(true)
  expect(pattern.lastIndex).toBe(0)
  expect(matchesPath("/guide", (path) => path.endsWith("guide"))).toBe(true)
})
