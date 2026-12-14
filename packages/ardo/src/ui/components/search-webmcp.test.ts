import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { ModelContext } from "./search-webmcp"

import { loadSearchIndex } from "./search-index"
import { registerSearchWebMcp } from "./search-webmcp"

vi.mock("./search-index", () => ({ loadSearchIndex: vi.fn() }))

type RegisterTool = ModelContext["registerTool"]
type RegisteredTool = Parameters<RegisterTool>[0]
type FakeContext = ModelContext & { registerTool: ReturnType<typeof vi.fn<RegisterTool>> }
type SearchResponse = {
  results?: Array<{
    title: string
    section?: string
    url: string
    markdownUrl?: string
    excerpt: string
  }>
  error?: { code: string; message: string }
}

const options = {
  locale: "en",
  loadIndex: loadSearchIndex,
  loadMarkdownPages: vi.fn(
    async () => [["/docs/guide/routing", "/docs/guide/routing.md"]] as const
  ),
  resolveHref: (to: string) => `/docs${to}`,
}

function fakeContext(): FakeContext {
  return { registerTool: vi.fn<RegisterTool>() }
}

function toolFrom(context: FakeContext, name = "search_documentation"): RegisteredTool {
  const tool = context.registerTool.mock.calls.find(([candidate]) => candidate.name === name)?.[0]
  if (tool === undefined) throw new Error("tool was not registered")
  return tool
}

/** Registers the tool on a fresh context and runs it with the given input. */
async function run(input: unknown, resolveHref = options.resolveHref): Promise<SearchResponse> {
  const context = fakeContext()
  registerSearchWebMcp(context, { ...options, resolveHref }, new AbortController().signal)
  return (await toolFrom(context).execute(input, {
    signal: new AbortController().signal,
  })) as SearchResponse
}

function mockIndex(hits: Array<Record<string, unknown>>) {
  const search = vi.fn(() => hits)
  vi.mocked(loadSearchIndex).mockResolvedValue({ search } as never)
  return search
}

beforeEach(() => {
  vi.stubGlobal("location", { origin: "https://docs.example.com" })
  vi.mocked(loadSearchIndex).mockReset()
  options.loadMarkdownPages.mockClear()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("registerSearchWebMcp", () => {
  it("registers both read-only tools once per context", () => {
    const context = fakeContext()
    const lifetime = new AbortController()

    registerSearchWebMcp(context, options, lifetime.signal)
    registerSearchWebMcp(context, options, lifetime.signal)

    expect(context.registerTool).toHaveBeenCalledTimes(2)
    expect(toolFrom(context, "read_documentation_page").annotations).toStrictEqual({
      readOnlyHint: true,
      untrustedContentHint: true,
    })
    const tool = toolFrom(context)
    expect(tool).toMatchObject({
      name: "search_documentation",
      annotations: { readOnlyHint: true, untrustedContentHint: true },
    })
    expect(tool.description).toContain("documentation")
    expect(context.registerTool.mock.calls[0]?.[1]).toStrictEqual({ signal: lifetime.signal })
  })

  it("does nothing without registerTool", () => {
    const signal = new AbortController().signal
    expect(() => registerSearchWebMcp(undefined, options, signal)).not.toThrow()
    expect(() => registerSearchWebMcp({} as ModelContext, options, signal)).not.toThrow()
    expect(loadSearchIndex).not.toHaveBeenCalled()
  })

  it("does not register when the signal is already aborted", () => {
    const context = fakeContext()
    const lifetime = new AbortController()
    lifetime.abort()

    registerSearchWebMcp(context, options, lifetime.signal)

    expect(context.registerTool).not.toHaveBeenCalled()
  })

  it("registers again after the previous registration is aborted", () => {
    const context = fakeContext()
    const first = new AbortController()
    registerSearchWebMcp(context, options, first.signal)
    first.abort()

    const second = new AbortController()
    registerSearchWebMcp(context, options, second.signal)

    expect(context.registerTool).toHaveBeenCalledTimes(4)
  })

  it("allows a retry when registerTool rejects", async () => {
    const context = fakeContext()
    context.registerTool.mockRejectedValueOnce(new Error("duplicate"))
    const lifetime = new AbortController()

    registerSearchWebMcp(context, options, lifetime.signal)
    await Promise.resolve()
    await Promise.resolve()

    registerSearchWebMcp(context, options, lifetime.signal)
    expect(context.registerTool.mock.calls.map(([tool]) => tool.name)).toStrictEqual([
      "search_documentation",
      "read_documentation_page",
      "search_documentation",
    ])
  })

  it("does not load the index at registration time", () => {
    registerSearchWebMcp(fakeContext(), options, new AbortController().signal)

    expect(loadSearchIndex).not.toHaveBeenCalled()
    expect(options.loadMarkdownPages).not.toHaveBeenCalled()
  })
})

describe("search_documentation input validation", () => {
  it.each([
    ["a non-object", "routing"],
    ["an array", ["routing"]],
    ["a missing query", {}],
    ["a blank query", { query: "   " }],
    ["a non-string query", { query: 42 }],
    ["a non-integer limit", { query: "routing", limit: 2.5 }],
    ["a string limit", { query: "routing", limit: "3" }],
  ])("returns invalid_input for %s", async (_label, input) => {
    const result = await run(input)

    expect(result.error?.code).toBe("invalid_input")
    expect(loadSearchIndex).not.toHaveBeenCalled()
  })

  it("rejects a query longer than 500 characters", async () => {
    const result = await run({ query: "a".repeat(501) })

    expect(result.error?.code).toBe("invalid_input")
  })
})

describe("search_documentation results", () => {
  it("searches the locale index with the trimmed query and maps hits", async () => {
    const search = mockIndex([
      {
        title: "Parameters",
        pageTitle: "Routing",
        excerpt: "Use dynamic segments.",
        path: "/guide/routing#parameters",
      },
      {
        title: "Routing",
        pageTitle: "Routing",
        excerpt: "Pages map to files.",
        path: "/guide/routing",
      },
    ])

    const result = await run({ query: "  routing  " })

    expect(loadSearchIndex).toHaveBeenCalledWith("en")
    expect(search).toHaveBeenCalledWith("routing")
    expect(result).toStrictEqual({
      results: [
        {
          title: "Routing",
          section: "Parameters",
          url: "https://docs.example.com/docs/guide/routing#parameters",
          markdownUrl: "https://docs.example.com/docs/guide/routing.md",
          excerpt: "Use dynamic segments.",
        },
        {
          title: "Routing",
          url: "https://docs.example.com/docs/guide/routing",
          markdownUrl: "https://docs.example.com/docs/guide/routing.md",
          excerpt: "Pages map to files.",
        },
      ],
    })
  })

  it("uses the same href resolver as site search links", async () => {
    const resolveHref = vi.fn((to: string) => `/base${to}`)
    mockIndex([{ title: "Intro", pageTitle: "Intro", excerpt: "", path: "/intro/" }])

    const result = await run({ query: "intro" }, resolveHref)

    expect(resolveHref).toHaveBeenCalledWith("/intro/")
    expect(result).toStrictEqual({
      results: [{ title: "Intro", url: "https://docs.example.com/base/intro/", excerpt: "" }],
    })
  })

  it.each([
    [{ query: "page" }, 5],
    [{ query: "page", limit: 0 }, 1],
    [{ query: "page", limit: -4 }, 1],
    [{ query: "page", limit: 3 }, 3],
    [{ query: "page", limit: 50 }, 20],
  ])("input %o returns at most %s results", async (input, expected) => {
    mockIndex(
      Array.from({ length: 30 }, (_, i) => ({
        title: `Page ${i}`,
        pageTitle: `Page ${i}`,
        excerpt: "",
        path: `/page-${i}`,
      }))
    )

    const result = await run(input)

    expect(result.results).toHaveLength(expected)
  })

  it("skips hits without a path and caps long excerpts", async () => {
    mockIndex([
      { title: "No path", pageTitle: "No path", excerpt: "x" },
      { title: "Long", pageTitle: "Long", excerpt: "y".repeat(5000), path: "/long" },
    ])

    const result = await run({ query: "long" })

    expect(result.results).toHaveLength(1)
    expect(result.results?.[0]?.excerpt).toHaveLength(1000)
  })

  it("returns index_unavailable when the index fails to load", async () => {
    vi.mocked(loadSearchIndex).mockRejectedValue(new Error("network down"))

    const result = await run({ query: "routing" })

    expect(result.error?.code).toBe("index_unavailable")
    expect(result.results).toBeUndefined()
  })
})

function registerTools() {
  const context = fakeContext()
  const { signal } = new AbortController()
  registerSearchWebMcp(context, options, signal)
  return {
    search: (input: unknown) => toolFrom(context).execute(input, { signal }),
    read: (input: unknown) =>
      toolFrom(context, "read_documentation_page").execute(input, { signal }),
  }
}

describe("read_documentation_page", () => {
  it("reads either URL returned by search and passes an excerpt for section-only hits", async () => {
    mockIndex([
      {
        title: "Parameters",
        pageTitle: "Routing",
        excerpt: "",
        path: "/guide/routing/#parameters",
      },
    ])
    const fetch = vi.fn(
      async () =>
        new Response("# Routing", {
          headers: { "Content-Type": "text/markdown; charset=utf-8" },
        })
    )
    vi.stubGlobal("fetch", fetch)
    const tools = registerTools()
    const { results } = (await tools.search({ query: "parameters" })) as SearchResponse
    const hit = results?.[0]
    expect(hit).toMatchObject({
      excerpt: "Parameters",
      markdownUrl: "https://docs.example.com/docs/guide/routing.md",
    })
    for (const url of [hit?.url, hit?.markdownUrl]) {
      await expect(tools.read({ url })).resolves.toStrictEqual({
        url: "https://docs.example.com/docs/guide/routing.md",
        markdown: "# Routing",
      })
    }
    expect(fetch).toHaveBeenCalledWith("https://docs.example.com/docs/guide/routing.md", {
      mode: "same-origin",
      redirect: "error",
      signal: expect.any(AbortSignal),
    })
    expect(options.loadMarkdownPages).toHaveBeenCalledTimes(1)
  })

  it.each([
    [{ url: "https://other.example.com/docs/guide/routing.md" }, "invalid_input"],
    [{ url: "//other.example.com/docs/guide/routing.md" }, "invalid_input"],
    [{ url: "https://x@docs.example.com/docs/guide/routing.md" }, "invalid_input"],
    [{ url: "blob:https://docs.example.com/docs/guide/routing.md" }, "invalid_input"],
    [{ url: "/.well-known/agent-skills/guide/SKILL.md" }, "page_unavailable"],
    [{ url: "/docs/v5/guide/routing.md" }, "page_unavailable"],
    [{ url: "/api/account" }, "page_unavailable"],
    [{ url: "/docs/old-routing.md" }, "page_unavailable"],
    [{}, "invalid_input"],
  ])("rejects %o without fetching it", async (input, code) => {
    const fetch = vi.fn()
    vi.stubGlobal("fetch", fetch)
    const { read } = registerTools()
    await expect(read(input)).resolves.toMatchObject({ error: { code } })
    expect(fetch).not.toHaveBeenCalled()
  })

  it("rejects an HTML response even if the request succeeds", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response("<html>", {
            headers: { "Content-Type": "text/html" },
          })
      )
    )
    await expect(registerTools().read({ url: "/docs/guide/routing/" })).resolves.toMatchObject({
      error: { code: "page_unavailable" },
    })
  })
})
