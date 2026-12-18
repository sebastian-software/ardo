import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import type { SearchTextShard } from "../shared/search-text"

import type { SearchDoc as BrowserSearchDoc } from "../ui/components/search-index"

import { completeSearchDocs, decodeSearchHeadings } from "../ui/components/build-search-index"
import { generateSearchIndex, type SearchDoc } from "./search-index"
import {
  encodeSearchHeadings,
  planSearch,
  readSearchModuleQuery,
  searchHeadingsModule,
  searchModuleId,
  searchTextModule,
} from "./search-modules"

let routesDir: string

beforeEach(async () => {
  routesDir = await fs.mkdtemp(path.join(os.tmpdir(), "ardo-search-modules-"))
})

afterEach(async () => {
  await fs.rm(routesDir, { force: true, recursive: true })
})

async function importModule<T>(code: string): Promise<T> {
  const url = `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`
  return (await import(/* @vite-ignore */ url)) as T
}

/** Encode records as the headings and text modules do, then restore them as the browser does. */
async function roundTrip(docs: SearchDoc[]) {
  const plan = planSearch(docs, undefined)
  const headings = searchHeadingsModule(plan, { pinned: false })
  const shardCount = headings.split("virtual:ardo/search-text?shard=").length - 1
  const shards: SearchTextShard[] = []
  for (let shard = 0; shard < shardCount; shard++) {
    const { default: value } = await importModule<{ default: SearchTextShard }>(
      searchTextModule(plan, shard)!
    )
    shards.push(value)
  }
  const first = decodeSearchHeadings(encodeSearchHeadings(docs))
  return { first, complete: completeSearchDocs(first, shards), shardCount }
}

function searchFields(doc: BrowserSearchDoc) {
  const { title, pageTitle, content, excerpt, section, table } = doc
  return { title, pageTitle, content, excerpt, path: doc.path, section, table }
}

describe("split search modules", () => {
  it("restores every record's text, excerpt, and headings in the browser", async () => {
    await fs.mkdir(path.join(routesDir, "guide"), { recursive: true })
    await fs.writeFile(
      path.join(routesDir, "guide", "setup.md"),
      [
        "---",
        "title: Setup",
        "description: Prepare a project.",
        "---",
        "",
        "Install the package first.",
        "",
        "## Setup",
        "",
        "Same title as the page.",
        "",
        "## Options",
        "",
        "### Theme",
        "",
        "Choose colors.",
        "",
        "#### Dark mode",
        "",
        "Follows the system.",
        "",
        "### Layout",
        "",
        "## Props",
        "",
        "| Name | Type |",
        "| --- | --- |",
        "| dark | boolean |",
        "",
        "## Long section",
        "",
        "word ".repeat(400),
      ].join("\n")
    )
    await fs.writeFile(path.join(routesDir, "index.md"), "# Home\n\nWelcome home.\n")
    const docs = await generateSearchIndex(routesDir)
    const { first, complete } = await roundTrip(docs)

    expect(complete.map((doc) => searchFields(doc))).toStrictEqual(
      docs.map((doc) => searchFields(doc))
    )
    expect(complete.map(({ id }) => id)).toStrictEqual(docs.map((_doc, index) => String(index)))
    // Before the text arrives, records index only their title, page title, and headings.
    const darkMode = first.find(({ title }) => title === "Dark mode")
    expect(darkMode).toMatchObject({
      content: "Dark mode Setup Options Theme",
      excerpt: "",
      path: "/guide/setup#dark-mode",
      section: "Guide",
    })
    expect(first.find(({ title }) => title === "Props")).toMatchObject({ table: true })
  })

  it("splits long text into shards and keeps headings that do not nest in order", async () => {
    // Every third record claims a hierarchy that does not follow the one before it.
    const hierarchies = [["Elsewhere"], [], []]
    const docs: SearchDoc[] = Array.from({ length: 40 }, (_unused, index) => {
      const title = `Heading ${index}`
      const headingHierarchy = [...hierarchies[index % 3], title]
      return {
        id: `page.md#h${index}`,
        title,
        pageTitle: "Page",
        content: `${[title, "Page", ...headingHierarchy.slice(0, -1)].join(" ")} ${"text ".repeat(4000)}${index}`,
        excerpt: `text text ${index}`,
        path: `/page#h${index}`,
        publicPath: `/page/#h${index}`,
        routePath: "/page",
        anchor: `h${index}`,
        headingHierarchy,
      }
    })
    // A record whose content does not start with its headings keeps its whole text.
    docs[1] = { ...docs[1], content: "Unrelated content" }
    const { complete, shardCount } = await roundTrip(docs)

    expect(shardCount).toBeGreaterThan(1)
    expect(complete.map((doc) => searchFields(doc))).toStrictEqual(
      docs.map((doc) => searchFields(doc))
    )
    expect(searchTextModule(planSearch(docs, undefined), shardCount)).toBeUndefined()
  })

  it("plans each locale once per scan and names the headings' generation", () => {
    const docs = [
      { id: "a", title: "A", pageTitle: "A", content: "A body", excerpt: "body", path: "/a" },
      { id: "b", title: "B", pageTitle: "B", content: "B body", excerpt: "body", path: "/b" },
    ].map((doc) => ({ ...doc, publicPath: doc.path, routePath: doc.path, headingHierarchy: [] }))
    const plan = planSearch(docs, undefined)

    expect(planSearch(docs, undefined)).toBe(plan)
    expect(searchHeadingsModule(plan, { pinned: true })).toContain(
      `virtual:ardo/search-text?shard=0&generation=${plan.generation}`
    )
    // Text edits keep the generation; a changed heading changes it.
    const edited = docs.map((doc) => ({ ...doc, content: `${doc.title} new body` }))
    const renamed = docs.map((doc) => ({ ...doc, title: "C", pageTitle: "C", content: "C" }))
    expect(planSearch(edited, undefined).generation).toBe(plan.generation)
    expect(planSearch(renamed, undefined).generation).not.toBe(plan.generation)
    // A body edit that moves a shard boundary changes it too.
    const grown = [{ ...docs[0], content: `A ${"long ".repeat(60_000)}` }, docs[1]]
    const split = planSearch(grown, undefined)
    expect(split.starts).toStrictEqual([0, 1])
    expect(split.generation).not.toBe(plan.generation)
  })

  it("names each locale's modules and reads their query back", () => {
    const id = searchModuleId("virtual:ardo/search-text", {
      locale: "pt BR",
      shard: 3,
      generation: "abc",
    })
    expect(id).toBe("virtual:ardo/search-text?locale=pt%20BR&shard=3&generation=abc")
    expect(readSearchModuleQuery(id)).toStrictEqual({
      locale: "pt BR",
      shard: 3,
      generation: "abc",
    })
    expect(searchModuleId("virtual:ardo/search-headings", { locale: "" })).toBe(
      "virtual:ardo/search-headings"
    )
    expect(readSearchModuleQuery("virtual:ardo/search-text?shard=x")).toStrictEqual({})
  })
})
