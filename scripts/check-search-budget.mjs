#!/usr/bin/env node
/**
 * Search payload budget for a large site (issue #887).
 *
 * Generates a synthetic site with 1,000 Markdown pages from the sentences and headings of
 * Ardo's own guides, builds it with the Basic example's setup, and measures the search
 * chunks. Opening search downloads the headings index (titles, headings, short excerpts).
 * A query then also downloads every text shard, so body search costs the headings plus all
 * shards: the text transfer is staged, not removed. Exits non-zero when a budget is exceeded.
 *
 *   node scripts/check-search-budget.mjs [--pages 1000] [--no-build]
 *
 * Updating budgets: like scripts/check-budgets.mjs, budgets leave headroom over the measured
 * baseline. Re-measure, update budget and baseline, and explain the change in the commit.
 */

import { execFileSync } from "node:child_process"
import { cp, mkdir, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises"
import path from "node:path"
import process from "node:process"
import { gzipSync } from "node:zlib"

const repoRoot = path.resolve(import.meta.dirname, "..")
const basicDir = path.join(repoRoot, "examples", "basic")
const siteDir = path.join(repoRoot, ".cache", "search-budget-site")
const assetsDir = path.join(siteDir, "build", "client", "assets")

const budgets = {
  firstSearchGzip: {
    // What opening search downloads and the first results wait for: titles and headings.
    label: "1,000-page first search (headings) gzip",
    budget: 100_000,
    baseline: "80.5 KB (2026-12, headings split from the text; was 1,718 KB in one chunk, #887)",
  },
  fullSearchGzip: {
    // What body matches wait for: the headings plus every text shard, fetched after a query.
    label: "1,000-page body search (headings + all shards) gzip",
    budget: 1_600_000,
    baseline: "1,397 KB (2026-12, headings and 18 text shards; was 1,718 KB)",
  },
  largestSearchChunkGzip: {
    // Each request stays small enough to arrive quickly on a slow connection.
    label: "1,000-page largest search chunk gzip",
    budget: 100_000,
    baseline: "80.5 KB (2026-12, the headings; text shards ≈75 KB)",
  },
}

const sum = (items, key) => items.reduce((total, item) => total + item[key], 0)

/** A small deterministic generator, so every run builds the same site. */
function createRandom(seed) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d_2b_79_f5) >>> 0
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296
  }
}

/** Prose sentences and headings from Ardo's guides, without code, JSX, or link targets. */
async function readCorpus() {
  const guideDir = path.join(repoRoot, "docs", "app", "content", "guide")
  const names = await readdir(guideDir)
  const files = names.filter((name) => name.endsWith(".mdx"))
  const sentences = []
  const headings = []
  for (const file of files) {
    const source = await readFile(path.join(guideDir, file), "utf8")
    const body = source.replace(/^---\n[\s\S]*?\n---\n/u, "").replaceAll(/^```[\s\S]*?^```/gmu, "")
    for (const line of body.split("\n")) {
      const heading = /^#{2,3} (.+)$/u.exec(line)
      if (heading != null) {
        headings.push(heading[1].replaceAll(/[`{}<>]/gu, "").trim())
        continue
      }
      if (!/^[A-Z]/u.test(line)) continue
      const prose = line.replaceAll(/\[([^\]]+)\]\([^)]*\)/gu, "$1").replaceAll(/[{}<>|*]/gu, "")
      for (const sentence of prose.split(/(?<=[.!?])\s+/u)) {
        if (sentence.length > 30) sentences.push(sentence)
      }
    }
  }
  return { sentences, headings: headings.filter((heading) => heading.length > 2) }
}

function generatePage(random, corpus, number) {
  const pick = (items) => items[Math.floor(random() * items.length)]
  const paragraph = () =>
    Array.from({ length: 2 + Math.floor(random() * 4) }, () => pick(corpus.sentences)).join(" ")
  const lines = [
    "---",
    `title: ${JSON.stringify(`${pick(corpus.headings)} ${number}`)}`,
    `description: ${JSON.stringify(pick(corpus.sentences))}`,
    "---",
    "",
    paragraph(),
    "",
  ]
  const sections = 6 + Math.floor(random() * 5)
  for (let section = 0; section < sections; section++) {
    lines.push(`${random() < 0.7 ? "##" : "###"} ${pick(corpus.headings)} ${section + 1}`, "")
    for (let block = 1 + Math.floor(random() * 3); block > 0; block--) {
      lines.push(paragraph(), "")
    }
  }
  return lines.join("\n")
}

async function generateSite(pageCount) {
  await rm(siteDir, { force: true, recursive: true })
  await mkdir(path.join(siteDir, "app", "routes"), { recursive: true })
  for (const file of ["ardo.config.ts", "package.json", "tsconfig.json", "app/root.tsx"]) {
    await cp(path.join(basicDir, file), path.join(siteDir, file))
  }
  await symlink(path.join(basicDir, "node_modules"), path.join(siteDir, "node_modules"), "dir")
  await writeFile(path.join(siteDir, "app", "routes", "index.md"), "# Large site\n\nSearch me.\n")
  const corpus = await readCorpus()
  const random = createRandom(887)
  const sectionCount = Math.ceil(pageCount / 50)
  for (let section = 1; section <= sectionCount; section++) {
    await mkdir(path.join(siteDir, "app", "routes", `area-${section}`))
  }
  const pages = Array.from({ length: pageCount }, (_, page) => [
    path.join(siteDir, "app", "routes", `area-${(page % sectionCount) + 1}`, `page-${page + 1}.md`),
    generatePage(random, corpus, page + 1),
  ])
  await Promise.all(pages.map(([file, content]) => writeFile(file, content)))
}

function build() {
  const start = performance.now()
  execFileSync(
    process.execPath,
    [path.join(basicDir, "node_modules", "ardo", "bin", "ardo.js"), "build"],
    {
      cwd: siteDir,
      stdio: ["ignore", "ignore", "inherit"],
    }
  )
  return Math.round(performance.now() - start)
}

async function measure() {
  const names = await readdir(assetsDir)
  const files = names.filter((name) => /^search-(?:headings|text_)/u.test(name))
  const chunks = await Promise.all(
    files.map(async (name) => {
      const content = await readFile(path.join(assetsDir, name))
      return { name, raw: content.length, gzip: gzipSync(content).length }
    })
  )
  const eager = chunks.filter(({ name }) => name.startsWith("search-headings"))
  if (eager.length !== 1) throw new Error(`Expected one eager search chunk, found ${eager.length}`)
  return {
    chunks: chunks.length,
    firstSearchGzip: eager[0].gzip,
    firstSearchRaw: eager[0].raw,
    fullSearchGzip: sum(chunks, "gzip"),
    fullSearchRaw: sum(chunks, "raw"),
    largestSearchChunkGzip: Math.max(...chunks.map(({ gzip }) => gzip)),
  }
}

const formatBytes = (bytes) => `${(bytes / 1024).toFixed(1)} KB`

async function main() {
  const pagesFlag = process.argv.indexOf("--pages")
  const pageCount = pagesFlag === -1 ? 1000 : Number(process.argv[pagesFlag + 1])
  if (!Number.isInteger(pageCount) || pageCount < 1) throw new Error("--pages needs a page count")

  if (!process.argv.includes("--no-build")) {
    await generateSite(pageCount)
    console.log(`[search-budget] built ${pageCount} pages in ${(build() / 1000).toFixed(1)} s`)
  }
  const result = await measure()
  console.log(
    `[search-budget] ${result.chunks} search chunks; first search (headings) ${formatBytes(result.firstSearchGzip)} gzip (${formatBytes(result.firstSearchRaw)} raw), body search (headings + all shards) ${formatBytes(result.fullSearchGzip)} gzip (${formatBytes(result.fullSearchRaw)} raw)\n`
  )
  if (pageCount !== 1000) return

  let failed = false
  for (const [key, { label, budget }] of Object.entries(budgets)) {
    const value = result[key]
    const ok = value <= budget
    failed ||= !ok
    const share = ((value / budget) * 100).toFixed(0)
    console.log(
      `[search-budget] ${ok ? "OK  " : "FAIL"} ${label}: ${formatBytes(value)} / ${formatBytes(budget)} (${share}%)`
    )
  }
  if (failed) {
    console.error(
      "\n[search-budget] Budget exceeded. If this is intentional, update" +
        " scripts/check-search-budget.mjs (budget + baseline) and explain why in the commit."
    )
    process.exit(1)
  }
  console.log("\n[search-budget] All budgets passed.")
}

try {
  await main()
} catch (error) {
  console.error(`[search-budget] ${error instanceof Error ? error.message : String(error)}`)
  process.exit(1)
}
