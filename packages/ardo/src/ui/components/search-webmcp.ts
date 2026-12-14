import type { loadSearchIndex } from "./search-index"

/** The subset of the WebMCP `document.modelContext` API this module uses. */
export type ModelContext = {
  registerTool: (tool: DocumentationWebMcpTool, options: { signal: AbortSignal }) => unknown
}

export type SearchWebMcpOptions = {
  /** Locale whose index site search uses, so the tool sees what readers see. */
  locale: string
  /** Site search's index loader, passed in so this module does not bundle a second copy. */
  loadIndex: typeof loadSearchIndex
  /** Public paths of HTML pages and their generated Markdown files, loaded on demand. */
  loadMarkdownPages: () => Promise<ReadonlyArray<readonly [string, string]>>
  /** Turns an internal path into the href site search links to (base path included). */
  resolveHref: (to: string) => string
}

type DocumentationWebMcpTool = {
  name: string
  description: string
  inputSchema: object
  annotations: { readOnlyHint: true; untrustedContentHint: true }
  execute: (
    input: unknown,
    options: { signal: AbortSignal }
  ) => Promise<SearchResponse | ReadResponse>
}

/** The resolved value; the browser serializes it to JSON for the agent. */
type SearchResponse = { results: SearchResult[] } | ToolError
type ReadResponse = { url: string; markdown: string } | ToolError
type ToolError = { error: { code: ToolErrorCode; message: string } }
type ToolErrorCode = "invalid_input" | "index_unavailable" | "page_unavailable"

type SearchResult = {
  title: string
  section?: string
  url: string
  markdownUrl?: string
  excerpt: string
}

type MarkdownPaths = {
  byPagePath: Map<string, string>
  markdownPaths: Set<string>
}

type SearchInput = { query: string; limit: number }

const DEFAULT_LIMIT = 5
const MAX_LIMIT = 20
const MAX_QUERY_LENGTH = 500
const MAX_EXCERPT_LENGTH = 1000

/** Track each tool so retrying one failed registration leaves the others alone. */
const activeContexts = new WeakMap<ModelContext, { names: Set<string>; signal: AbortSignal }>()

/** Register the documentation tools until `signal` aborts, if the browser supports WebMCP. */
export function registerSearchWebMcp(
  context: ModelContext | undefined,
  options: SearchWebMcpOptions,
  signal: AbortSignal
): void {
  if (typeof context?.registerTool !== "function" || signal.aborted) return
  let registration = activeContexts.get(context)
  if (registration == null) {
    registration = { names: new Set(), signal }
    activeContexts.set(context, registration)
    signal.addEventListener("abort", () => activeContexts.delete(context), { once: true })
  }

  const loadPaths = createMarkdownPathsLoader(options.loadMarkdownPages)
  for (const tool of [searchTool({ ...options, loadPaths }), readTool(loadPaths)]) {
    const { names } = registration
    if (names.has(tool.name)) continue
    names.add(tool.name)
    try {
      void Promise.resolve(context.registerTool(tool, { signal: registration.signal })).catch(
        () => {
          names.delete(tool.name)
        }
      )
    } catch {
      names.delete(tool.name)
    }
  }
}

type SearchToolOptions = SearchWebMcpOptions & { loadPaths: () => Promise<MarkdownPaths> }

function searchTool(options: SearchToolOptions): DocumentationWebMcpTool {
  return {
    name: "search_documentation",
    description:
      "Search this documentation site for relevant pages and sections. Returns page titles, section headings, absolute URLs, Markdown URLs where available, and plain-text excerpts.",
    inputSchema: {
      type: "object",
      required: ["query"],
      additionalProperties: false,
      properties: {
        query: {
          type: "string",
          minLength: 1,
          maxLength: MAX_QUERY_LENGTH,
          pattern: "\\S",
          description: "Words or phrases to search for.",
        },
        limit: {
          type: "integer",
          minimum: 1,
          maximum: MAX_LIMIT,
          default: DEFAULT_LIMIT,
          description: "Maximum number of results, from 1 to 20.",
        },
      },
    },
    annotations: { readOnlyHint: true, untrustedContentHint: true },
    execute: (input, { signal }) => executeSearch(input, options, signal),
  }
}

function readTool(loadPaths: () => Promise<MarkdownPaths>): DocumentationWebMcpTool {
  return {
    name: "read_documentation_page",
    description: "Read a documentation page on this site as Markdown.",
    inputSchema: {
      type: "object",
      required: ["url"],
      additionalProperties: false,
      properties: {
        url: {
          type: "string",
          minLength: 1,
          description: "The documentation page URL or markdownUrl from search_documentation.",
        },
      },
    },
    annotations: { readOnlyHint: true, untrustedContentHint: true },
    execute: (input, { signal }) => executeRead(input, loadPaths, signal),
  }
}

function createMarkdownPathsLoader(loadPages: SearchWebMcpOptions["loadMarkdownPages"]) {
  let loaded: Promise<MarkdownPaths> | undefined
  return () => {
    loaded ??= loadPages()
      .then((pages) => {
        const byPagePath = new Map(
          pages.map(([page, markdown]) => [
            pagePathKey(new URL(page, globalThis.location.origin).pathname),
            new URL(markdown, globalThis.location.origin).pathname,
          ])
        )
        return { byPagePath, markdownPaths: new Set(byPagePath.values()) }
      })
      .catch((error: unknown) => {
        loaded = undefined
        throw error
      })
    return loaded
  }
}

function pagePathKey(pathname: string): string {
  return pathname.replace(/\/+$/u, "")
}

async function executeSearch(
  input: unknown,
  options: SearchToolOptions,
  signal: AbortSignal
): Promise<SearchResponse> {
  const parsed = parseSearchInput(input)
  if (typeof parsed === "string") return errorResult("invalid_input", parsed)

  let index: Awaited<ReturnType<typeof loadSearchIndex>>
  try {
    // The index loads on the first call, not at registration.
    index = await options.loadIndex(options.locale)
  } catch {
    signal.throwIfAborted()
    return errorResult(
      "index_unavailable",
      "The documentation search index could not be loaded. Reload the page and try again."
    )
  }
  signal.throwIfAborted()

  const hits = index.search(parsed.query).slice(0, parsed.limit)
  if (hits.length === 0) return { results: [] }
  // The text index can still answer searches if loading the Markdown path list fails.
  const paths = await options.loadPaths().catch(() => null)
  signal.throwIfAborted()
  return { results: hits.flatMap((hit) => toSearchResult(hit, options, paths)) }
}

async function executeRead(
  input: unknown,
  loadPaths: () => Promise<MarkdownPaths>,
  signal: AbortSignal
): Promise<ReadResponse> {
  const page = parsePageUrl(input)
  if (page == null)
    return errorResult("invalid_input", "url must be a URL on this documentation site.")

  return readMarkdown(page, loadPaths, signal).catch(() => {
    signal.throwIfAborted()
    return pageUnavailable()
  })
}

async function readMarkdown(
  page: URL,
  loadPaths: () => Promise<MarkdownPaths>,
  signal: AbortSignal
): Promise<ReadResponse> {
  signal.throwIfAborted()
  const { byPagePath, markdownPaths } = await loadPaths()
  signal.throwIfAborted()
  const markdownPath = markdownPaths.has(page.pathname)
    ? page.pathname
    : byPagePath.get(pagePathKey(page.pathname))
  if (markdownPath == null) return pageUnavailable()

  // Only fetch exported pages, and reject any server redirect before following it.
  const url = markdownUrl(markdownPath)
  const response = await fetch(url, { mode: "same-origin", redirect: "error", signal })
  const mediaType = response.headers.get("Content-Type")?.split(";", 1)[0].trim().toLowerCase()
  if (!response.ok || (mediaType !== "text/markdown" && mediaType !== "text/plain")) {
    return pageUnavailable()
  }
  const markdown = await response.text()
  signal.throwIfAborted()
  return { url, markdown }
}

function markdownUrl(pathname: string): string {
  const url = new URL(globalThis.location.origin)
  url.pathname = pathname
  return url.href
}

function parsePageUrl(input: unknown): URL | undefined {
  if (typeof input !== "object" || input === null || Array.isArray(input)) return
  const { url } = input as Record<string, unknown>
  if (typeof url !== "string" || url.trim() === "") return
  try {
    const parsed = new URL(url, globalThis.location.origin)
    if (
      parsed.origin === globalThis.location.origin &&
      (parsed.protocol === "https:" || parsed.protocol === "http:") &&
      parsed.username === "" &&
      parsed.password === ""
    ) {
      return parsed
    }
  } catch {
    // Invalid URL.
  }
}

function pageUnavailable(): ToolError {
  return errorResult("page_unavailable", "This documentation page's Markdown could not be loaded.")
}

/** Returns the parsed input, or the message for the first problem found. */
function parseSearchInput(input: unknown): SearchInput | string {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return "Input must be an object with a query string."
  }
  const { query, limit } = input as Record<string, unknown>
  if (typeof query !== "string" || query.trim() === "") {
    return "query must be a non-empty string."
  }
  const trimmed = query.trim()
  if ([...trimmed].length > MAX_QUERY_LENGTH) {
    return `query must be at most ${MAX_QUERY_LENGTH} characters.`
  }
  if (limit !== undefined && (typeof limit !== "number" || !Number.isInteger(limit))) {
    return "limit must be an integer."
  }
  const requested = limit ?? DEFAULT_LIMIT
  return { query: trimmed, limit: Math.min(MAX_LIMIT, Math.max(1, requested)) }
}

/**
 * Maps an index hit to the tool's result. `title` is the page title; `section` is the heading the
 * hit points into, when it is not the page itself.
 */
function toSearchResult(
  hit: unknown,
  options: SearchWebMcpOptions,
  paths: MarkdownPaths | null
): SearchResult[] {
  if (typeof hit !== "object" || hit === null) return []
  const fields = hit as Record<string, unknown>
  if (typeof fields.path !== "string") return []

  const hitTitle = typeof fields.title === "string" ? fields.title : ""
  const pageTitle = typeof fields.pageTitle === "string" ? fields.pageTitle : hitTitle
  const url = new URL(options.resolveHref(fields.path), globalThis.location.origin)
  const markdownPath =
    url.origin === globalThis.location.origin && paths?.byPagePath.get(pagePathKey(url.pathname))
  const excerpt =
    (typeof fields.excerpt === "string" && fields.excerpt.trim()) ||
    (url.hash === "" ? "" : hitTitle || pageTitle)
  return [
    {
      title: pageTitle,
      ...(hitTitle !== "" && hitTitle !== pageTitle ? { section: hitTitle } : {}),
      url: url.href,
      ...(markdownPath ? { markdownUrl: markdownUrl(markdownPath) } : {}),
      excerpt: [...excerpt].slice(0, MAX_EXCERPT_LENGTH).join(""),
    },
  ]
}

function errorResult(code: ToolErrorCode, message: string): ToolError {
  return { error: { code, message } }
}
