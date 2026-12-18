import MiniSearch, { type Options } from "minisearch"

import type { SearchDoc } from "./search-index"

import {
  joinSearchHeadings,
  type SearchHeadingsPage,
  type SearchTextShard,
} from "../../shared/search-text"

/** Work per slice. Well under the 50 ms long-task threshold, so typing stays responsive. */
const SLICE_MS = 8

type Scheduler = { yield?: () => Promise<void> }

/** Let the browser handle input and paint before the next slice. */
function yieldToMain(): Promise<void> {
  const scheduler = (globalThis as { scheduler?: Scheduler }).scheduler
  if (typeof scheduler?.yield === "function") return scheduler.yield()
  return new Promise((resolve) => {
    setTimeout(resolve, 0)
  })
}

/**
 * Build the index in short slices instead of one `addAll` call. A large site has thousands of
 * section records, and indexing them in one task blocks the page while the reader types.
 */
export async function buildSearchIndex<T>(docs: T[], options: Options<T>): Promise<MiniSearch<T>> {
  const index = new MiniSearch<T>(options)
  let next = 0
  while (next < docs.length) {
    const deadline = performance.now() + SLICE_MS
    do index.add(docs[next++])
    while (next < docs.length && performance.now() < deadline)
    if (next < docs.length) await yieldToMain()
  }
  return index
}

/** Restore records from the headings module. Their position is their ID in every index. */
export function decodeSearchHeadings(pages: SearchHeadingsPage[]): SearchDoc[] {
  const docs: SearchDoc[] = []
  for (const [pagePath, pageTitle, section, ...records] of pages) {
    let previous: readonly string[] = []
    for (const [anchor, recordTitle, encodedHierarchy, table] of records) {
      const title = recordTitle === 0 ? pageTitle : recordTitle
      const hierarchy = Array.isArray(encodedHierarchy)
        ? encodedHierarchy
        : encodedHierarchy === 0
          ? [pageTitle]
          : [...previous.slice(0, encodedHierarchy - 1), title]
      previous = hierarchy
      docs.push({
        id: String(docs.length),
        title,
        pageTitle,
        content: joinSearchHeadings(title, pageTitle, hierarchy),
        excerpt: "",
        path: anchor === 0 ? pagePath : `${pagePath}#${anchor}`,
        ...(section === 0 ? {} : { section }),
        ...(table === 1 ? { table: true } : {}),
      })
    }
  }
  return docs
}

/** Add each shard's text and excerpts to the records the headings module restored. */
export function completeSearchDocs(docs: SearchDoc[], shards: SearchTextShard[]): SearchDoc[] {
  const complete = [...docs]
  for (const [start, records] of shards) {
    for (const [offset, [text, excerpt, whole]] of records.entries()) {
      const doc = complete[start + offset]
      // A development server edit can change the records between the two requests.
      if (doc == null) continue
      const content = whole === 1 ? text : doc.content + text
      complete[start + offset] = {
        ...doc,
        content,
        excerpt: typeof excerpt === "string" ? excerpt : content.slice(...excerpt),
      }
    }
  }
  return complete
}
