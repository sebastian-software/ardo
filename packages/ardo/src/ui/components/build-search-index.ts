import MiniSearch, { type Options } from "minisearch"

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
