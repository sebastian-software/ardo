#!/usr/bin/env node
/**
 * Performance budgets for the Ardo docs site (issue #178).
 *
 * Builds the docs site (unless --no-build is passed), then checks the
 * build output against the budgets below. Exits non-zero when a budget
 * is exceeded, so CI fails on material regressions.
 *
 * Updating budgets: budgets are intentionally generous headroom over the
 * measured baseline (see `baseline` fields), not tight targets. When a
 * deliberate change moves a metric past its budget, re-measure locally
 * with `node scripts/check-budgets.mjs`, update the budget AND baseline
 * here, and explain the increase in the commit message.
 */

import { execSync } from "node:child_process"
import { readdir, readFile, stat } from "node:fs/promises"
import path from "node:path"
import process from "node:process"
import { gzipSync } from "node:zlib"

const repoRoot = path.resolve(import.meta.dirname, "..")
const clientDir = path.join(repoRoot, "docs", "build", "client")

/**
 * All sizes are gzip bytes (what actually goes over the wire).
 * Durations are wall-clock milliseconds with roomy caps:
 * CI machines vary, so time budgets only catch several-fold regressions.
 */
const budgets = {
  entryClientGzip: {
    // React has its own chunk, so it stays cached across deploys. The entry
    // carries Ardo's UI shell, the site config, and the logical path of every
    // route, and changes with every build. Page loaders live in a lazily
    // imported chunk, so a new page adds only its path, a few bytes. React DOM
    // or the route table back in the entry would fail this.
    // 2026-11: coordinated recovery/share/comparison/images checkpoint e8f5ccb measures
    // 12,122 B versus main 10,490 B (+1,632 B, mainly recovery +1,454 B). This is
    // additive existing code and route metadata, without a new shared dependency.
    // 2026-12: the audit fix batch (#604-#689: new UI labels, active-path matching,
    // search and drawer keyboard handling) moved main to about 12.6 KB without a new
    // dependency. Raised to 13,000 B to keep ~3% headroom over that.
    label: "entry-client gzip",
    budget: 13_000,
    baseline:
      "12,122 B (2026-11, coordinated all-four checkpoint e8f5ccb; main 10,490 B, +1,632 B)",
  },
  pageEagerJsGzip: {
    // What one visitor downloads to open a page: React, the entry, the shared UI chunks,
    // and that page's own content chunk. New pages don't move it; a library that lands in
    // a shared chunk, or one page that grows very large, does. Keep this one tight.
    // 2026-11: lowered from 225 KB by the ≈36 KB the entry lost with the route table.
    // 2026-12: lowered from 189,000 B by the ≈17 KB the shared UI chunk lost when the generated
    // sidebars split per locale and section (#631); a page preloads only its own section's tree.
    // 2026-12: raised from 172,000 B. Loading search headings first and refining with the text
    // (#887) adds ≈0.5 KB to the eager search code; main was already at 167.6 KB of 168.0 KB.
    // The first search download fell from ≈159 KB to ≈11 KB per locale in exchange.
    label: "largest page eager JS gzip",
    budget: 174_000,
    baseline: "≈168.1 KB largest page, ≈147 KB median (2026-12, v7/de/guide/layout-and-navigation)",
  },
  eagerJsGzip: {
    // Largest union of HTML-referenced JS for one locale. Catalogs are
    // checked separately because the active catalog loads before hydration.
    // Every page's MDX and every generated API page add a chunk, so this follows the
    // amount of documentation, not what a visitor loads. Deliberately roomy, like the
    // total below: it only catches runaway growth, and pageEagerJsGzip guards visitors.
    label: "largest locale eager JS gzip",
    // Five more package entries add about 100 independently loaded reference pages per locale.
    budget: 1_000_000,
    baseline: "≈909,000 B per locale (2026-12, expanded package reference)",
  },
  totalJsGzip: {
    // Everything emitted, including lazily loaded chunks. Deliberately
    // roomy — this only catches runaway output growth.
    label: "total client JS gzip",
    // 2026-11: coordinated recovery/share/comparison/images checkpoint e8f5ccb adds
    // generated API references and four-locale guides/comparison content. Aggregate
    // output grows by 147,130 B; the per-visitor page budget stays unchanged.
    // Full section search adds lazy text for all four locales; page eager JS is unchanged.
    // 2026-12: ardo/config exports the defineArdoConfig option types, which adds four
    // generated API reference pages per locale; page eager JS is unchanged.
    // Custom Pages and the new route and collection API references ship in four locales.
    // These are separate page chunks. Keep the per-page, entry and search limits unchanged.
    // The expanded API adds 400 page chunks. Shared icon props are rendered once per locale.
    budget: 4_200_000,
    baseline: "≈3,905,000 B (2026-12, expanded package reference in four languages)",
  },
  searchFirstGzip: {
    // What the first query waits for: one locale's titles and headings. The text follows.
    label: "largest locale first search gzip",
    budget: 16_000,
    baseline: "≈11 KB per locale (2026-12, headings split from the text, #887)",
  },
  searchIndexGzip: {
    // Loaded when a reader first focuses search, not with the page: one locale's headings
    // and all of its text shards.
    label: "largest locale search index gzip",
    // 2026-11: the same coordinated all-four checkpoint adds 7,042 B of generated
    // API, guide, and comparison text to the largest locale search index.
    // Full section text makes terms beyond the 2,000-character excerpt searchable.
    // 2026-12: API pages render @see, @throws, @since, and property examples
    // (#673); the property examples of Ardo's own API add about 2.5 KB.
    // Index all the additional declarations, with one copy of the shared SVG props table.
    // 2026-12: the split into headings and text shards (#887) writes each page's fields once
    // and leaves the headings out of the text, which brings the total down by about 14 KB.
    budget: 172_000,
    baseline: "≈145,000 B (2026-12, headings and text shards)",
  },
  catalogGzip: {
    label: "largest locale catalog gzip",
    budget: 10_000,
    baseline: "≈8 KB per locale (2026-10, compiled UI and MDX catalog fragments)",
  },
  buildDurationMs: {
    // 2026-12: lowered from 300 s, which let a 10-20x slowdown pass (#661). 60 s is
    // about 4x the local baseline and 2x the slowest recent CI run (17-29 s).
    label: "docs build duration",
    budget: 60_000,
    baseline: "≈15 s local, 17-29 s CI (2026-12, four-locale static site)",
  },
}

async function collectFiles(dir, extension) {
  const entries = await readdir(dir, { withFileTypes: true })
  const files = []
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      files.push(...(await collectFiles(fullPath, extension)))
    } else if (entry.name.endsWith(extension)) {
      files.push(fullPath)
    }
  }
  return files
}

async function gzipSize(filePath) {
  const content = await readFile(filePath)
  return gzipSync(content).length
}

function formatBytes(bytes) {
  return `${(bytes / 1024).toFixed(1)} KB`
}

function formatMs(ms) {
  return `${(ms / 1000).toFixed(1)} s`
}

async function measureEntryClient(jsFiles) {
  const entryFiles = jsFiles.filter((file) => path.basename(file).startsWith("entry-client-"))
  if (entryFiles.length === 0) {
    throw new Error(`No entry-client-*.js found in ${clientDir}`)
  }
  const sizes = await Promise.all(entryFiles.map((file) => gzipSize(file)))
  return Math.max(...sizes)
}

async function measureTotalJs(jsFiles) {
  const sizes = await Promise.all(jsFiles.map((file) => gzipSize(file)))
  return sizes.reduce((sum, size) => sum + size, 0)
}

/**
 * Sums the gzip size of every JS file referenced from prerendered HTML
 * via <script src> or <link rel="modulepreload"> for one locale. Each
 * chunk counts once, so this is an aggregate route-content metric, not
 * one visitor's initial download. Lazily imported chunks are excluded.
 */
async function measureEagerJs(jsFiles, directory) {
  const htmlFiles = await collectFiles(directory, ".html")
  const referenced = new Set()
  const referencePattern = /(?:src|href)="([^"]+\.js)"/g

  for (const htmlFile of htmlFiles) {
    const html = await readFile(htmlFile, "utf8")
    for (const match of html.matchAll(referencePattern)) {
      referenced.add(path.basename(match[1]))
    }
  }

  const eagerFiles = jsFiles.filter((file) => referenced.has(path.basename(file)))
  if (eagerFiles.length === 0) {
    throw new Error("No JS files referenced from prerendered HTML — check the reference pattern")
  }
  const sizes = await Promise.all(eagerFiles.map((file) => gzipSize(file)))
  return { count: eagerFiles.length, total: sizes.reduce((sum, size) => sum + size, 0) }
}

/**
 * The JS one visitor downloads to open a page: the gzip size of every file its HTML references
 * through <script src> or <link rel="modulepreload">. Returns the largest page and the median,
 * so the budget follows the heaviest page rather than the amount of documentation.
 */
async function measurePageEagerJs(jsFiles, directory) {
  const filesByName = new Map(jsFiles.map((file) => [path.basename(file), file]))
  const sizes = new Map()
  const sizeOf = async (name) => {
    if (!sizes.has(name)) sizes.set(name, await gzipSize(filesByName.get(name)))
    return sizes.get(name)
  }
  const referencePattern = /(?:src|href)="([^"]+\.js)"/g
  const pages = []
  for (const htmlFile of await collectFiles(directory, ".html")) {
    const html = await readFile(htmlFile, "utf8")
    const names = new Set(
      [...html.matchAll(referencePattern)]
        .map((match) => path.basename(match[1]))
        .filter((name) => filesByName.has(name))
    )
    let total = 0
    for (const name of names) total += await sizeOf(name)
    pages.push({ page: path.relative(clientDir, path.dirname(htmlFile)), total })
  }
  if (pages.length === 0) throw new Error(`No prerendered pages found in ${directory}`)
  pages.sort((left, right) => left.total - right.total)
  return { largest: pages.at(-1), median: pages[Math.floor(pages.length / 2)].total }
}

/**
 * Each locale's search: the headings chunk the first query waits for, and the total with the
 * text shards that follow. Only the current build's assets count, not version snapshots.
 */
async function measureLocaleSearch(jsFiles, locales) {
  const assetsDir = path.join(clientDir, "assets")
  const assets = jsFiles.filter((file) => path.dirname(file) === assetsDir)
  const named = (prefix) => assets.filter((file) => path.basename(file).startsWith(prefix))
  const searches = await Promise.all(
    locales.map(async (locale) => {
      const headings = named(`search-headings_locale_${locale}-`)
      if (headings.length !== 1)
        throw new Error(`Expected one search-headings_locale_${locale} chunk`)
      const text = named(`search-text_locale_${locale}_shard_`)
      const sizes = await Promise.all([...headings, ...text].map((file) => gzipSize(file)))
      return { first: sizes[0], total: sizes.reduce((sum, size) => sum + size, 0) }
    })
  )
  return {
    first: Math.max(...searches.map(({ first }) => first)),
    total: Math.max(...searches.map(({ total }) => total)),
  }
}

/** Bound the complete active-locale catalog, including fragments from lazy routes. */
async function measureLocaleCatalogs(jsFiles, locales) {
  const totals = await Promise.all(
    locales.map(async (locale) => {
      const files = jsFiles.filter((file) => {
        const name = path.basename(file)
        return name.startsWith("palamedes-m-") && name.includes(`.${locale}-`)
      })
      if (files.length === 0) throw new Error(`Missing Palamedes ${locale} catalog fragments`)
      const sizes = await Promise.all(files.map((file) => gzipSize(file)))
      return sizes.reduce((sum, size) => sum + size, 0)
    })
  )
  return Math.max(...totals)
}

function runDocsBuild() {
  const start = performance.now()
  execSync("pnpm docs:build", { cwd: repoRoot, stdio: "inherit" })
  return Math.round(performance.now() - start)
}

async function main() {
  const skipBuild = process.argv.includes("--no-build")

  let buildDurationMs
  if (skipBuild) {
    console.log("[budgets] --no-build: reusing existing docs/build output\n")
  } else {
    buildDurationMs = runDocsBuild()
    console.log()
  }

  const clientStat = await stat(clientDir).catch(() => null)
  if (clientStat == null || !clientStat.isDirectory()) {
    throw new Error(`Docs build output not found at ${clientDir} — run \`pnpm docs:build\``)
  }

  const jsFiles = await collectFiles(clientDir, ".js")
  const manifest = JSON.parse(await readFile(path.join(clientDir, "versions.json"), "utf8"))
  const current = manifest.versions.find((version) => version.id === manifest.current)
  if (current?.locales?.length !== 4)
    throw new Error("The docs budget expects four declared locales")
  const eagerByLocale = await Promise.all(
    current.locales.map(async (locale) => ({
      locale,
      ...(await measureEagerJs(
        jsFiles,
        path.join(clientDir, current.path.replace(/^\//u, ""), locale)
      )),
    }))
  )
  let eager = eagerByLocale[0]
  for (const item of eagerByLocale) if (item.total > eager.total) eager = item
  const pageEager = await measurePageEagerJs(
    jsFiles,
    path.join(clientDir, current.path.replace(/^\//u, ""))
  )
  const search = await measureLocaleSearch(jsFiles, current.locales)
  const catalog = await measureLocaleCatalogs(jsFiles, current.locales)

  const results = [
    { key: "entryClientGzip", value: await measureEntryClient(jsFiles), format: formatBytes },
    { key: "pageEagerJsGzip", value: pageEager.largest.total, format: formatBytes },
    { key: "eagerJsGzip", value: eager.total, format: formatBytes },
    { key: "totalJsGzip", value: await measureTotalJs(jsFiles), format: formatBytes },
    { key: "searchFirstGzip", value: search.first, format: formatBytes },
    { key: "searchIndexGzip", value: search.total, format: formatBytes },
    { key: "catalogGzip", value: catalog, format: formatBytes },
  ]
  if (buildDurationMs != null) {
    results.push({ key: "buildDurationMs", value: buildDurationMs, format: formatMs })
  }

  console.log(
    `[budgets] locale eager JS: ${eagerByLocale.map((item) => `${item.locale} ${formatBytes(item.total)}`).join(", ")}`
  )
  console.log(
    `[budgets] page eager JS: largest ${formatBytes(pageEager.largest.total)} (${pageEager.largest.page}), median ${formatBytes(pageEager.median)}`
  )
  console.log(`[budgets] client JS files: ${jsFiles.length} (${eager.count} eager)\n`)

  let failed = false
  for (const { key, value, format } of results) {
    const { label, budget } = budgets[key]
    const ok = value <= budget
    const status = ok ? "OK  " : "FAIL"
    const share = ((value / budget) * 100).toFixed(0)
    console.log(`[budgets] ${status} ${label}: ${format(value)} / ${format(budget)} (${share}%)`)
    if (!ok) {
      failed = true
    }
  }

  if (failed) {
    console.error(
      "\n[budgets] Budget exceeded. If this regression is intentional, update" +
        " scripts/check-budgets.mjs (budget + baseline) and explain why in the commit."
    )
    process.exit(1)
  }

  console.log("\n[budgets] All budgets passed.")
}

try {
  await main()
} catch (error) {
  console.error(`[budgets] ${error instanceof Error ? error.message : String(error)}`)
  process.exit(1)
}
