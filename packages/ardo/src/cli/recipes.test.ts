import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

import { listRecipes, recipesDirectory } from "./add"

const repositoryRoot = path.resolve(import.meta.dirname, "../../../..")
const apiDocsGuide = path.join(repositoryRoot, "docs/app/content/guide/api-documentation.mdx")

/** The compiler and parser pins from the `pnpm add -D typescript@… oxc-parser@…` install line. */
function pinnedVersions(source: string): string[] {
  return /pnpm add -D typescript@(\S+) oxc-parser@(\S+)/u.exec(source)?.slice(1) ?? []
}

const stepHeadings = [
  /^Check the existing setup$/u,
  /^Inspect the project$/u,
  /^Confirm the plan$/u,
  /^Apply the change$/u,
  /^Verify$/u,
]

describe("shipped agent recipes", () => {
  const recipes = listRecipes()

  it("ships the setup and migration recipes", () => {
    expect(recipes.map((recipe) => recipe.name)).toStrictEqual([
      "api-reference",
      "locale",
      "migrate-docs",
      "version",
    ])
  })

  it.each(recipes.map((recipe) => [recipe.name, recipe] as const))(
    "%s has valid frontmatter and one H1 title",
    (_name, recipe) => {
      expect(recipe.markdown.startsWith("---\n")).toBe(true)
      expect(recipe.description.trim()).not.toBe("")
      expect(recipe.description).not.toContain("\n")
      expect(recipe.markdown.match(/^# /gmu)).toHaveLength(1)
    }
  )

  it.each(recipes.map((recipe) => [recipe.name, recipe] as const))(
    "%s follows the five steps in order",
    (_name, recipe) => {
      const headings = [...recipe.markdown.matchAll(/^## (.+)$/gmu)].map((match) =>
        String(match[1])
      )
      expect(headings).toHaveLength(stepHeadings.length)
      stepHeadings.forEach((pattern, index) => {
        expect(headings[index]).toMatch(pattern)
      })
    }
  )

  it.each(recipes.map((recipe) => [recipe.name, recipe] as const))(
    "%s checks for an existing setup and stops before it edits anything",
    (_name, recipe) => {
      expect(recipe.markdown).toMatch(
        /## Check the existing setup\n[\s\S]*\bstop\b[\s\S]*## Inspect the project/u
      )
    }
  )

  it("verifies retained versions in the deployment build", () => {
    expect(recipes.find((recipe) => recipe.name === "version")?.markdown).toContain(
      "ardo build --snapshots version-snapshots"
    )
  })

  it.each(recipes.map((recipe) => [recipe.name, recipe] as const))(
    "%s verifies with the build and describes how to run ardo check",
    (_name, recipe) => {
      expect(recipe.markdown).toMatch(/## Verify[\s\S]*pnpm (?:exec ardo )?build/u)
      expect(recipe.markdown).toMatch(/## Verify[\s\S]*ardo check/u)
    }
  )

  it("pins the same compiler and parser as the API documentation guide", () => {
    const guide = readFileSync(apiDocsGuide, "utf8")
    const recipe = readFileSync(path.join(recipesDirectory, "api-reference.md"), "utf8")
    expect(pinnedVersions(guide)).toHaveLength(2)
    expect(pinnedVersions(recipe)).toStrictEqual(pinnedVersions(guide))
  })

  it("documents the compiler and parser that the catalog and API fixtures test", () => {
    const [typescript, oxcParser] = pinnedVersions(readFileSync(apiDocsGuide, "utf8"))
    const catalog = readFileSync(path.join(repositoryRoot, "pnpm-workspace.yaml"), "utf8")
    expect(/^ {2}"typescript": "([^"]+)"$/mu.exec(catalog)?.[1]).toBe(typescript)
    expect(/^ {2}"oxc-parser": "([^"]+)"$/mu.exec(catalog)?.[1]).toBe(oxcParser)

    const typedocGuide = readFileSync(
      path.join(repositoryRoot, "docs/app/content/guide/releases/migrate-from-typedoc.mdx"),
      "utf8"
    )
    expect(pinnedVersions(typedocGuide)).toStrictEqual([typescript, oxcParser])
    expect(
      readFileSync(path.join(repositoryRoot, "packages/ardo/src/api/native-compiler.ts"), "utf8")
    ).toContain(
      `Install typescript@${typescript} oxc-parser@${oxcParser} in the documentation package`
    )

    for (const fixture of ["native-api", "multiple-api-projects"]) {
      const manifest = JSON.parse(
        readFileSync(path.join(repositoryRoot, "tests/fixtures", fixture, "package.json"), "utf8")
      ) as { devDependencies: Record<string, string> }
      expect(manifest.devDependencies).toMatchObject({
        typescript,
        "oxc-parser": oxcParser,
      })
    }
  })
})
