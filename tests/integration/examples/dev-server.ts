import { spawn, type ChildProcess } from "node:child_process"
import { createConnection, createServer } from "node:net"
import { setTimeout as delay } from "node:timers/promises"
import { expect } from "vitest"

const devHost = "127.0.0.1"

async function getAvailablePort(): Promise<number> {
  const server = createServer()
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject)
    server.listen(0, devHost, resolve)
  })
  const address = server.address()
  if (address == null || typeof address === "string") {
    await new Promise<void>((resolve) => {
      server.close(() => resolve())
    })
    throw new Error("Could not determine a free port for the Ardo server smoke test")
  }
  const port = address.port
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error == null ? resolve() : reject(error)))
  })
  return port
}

function isPortReady(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = createConnection({ host: devHost, port })
    const finish = (connected: boolean) => {
      socket.destroy()
      resolve(connected)
    }
    socket.setTimeout(500)
    socket.once("connect", () => finish(true))
    socket.once("error", () => finish(false))
    socket.once("timeout", () => finish(false))
  })
}

type ServerState = { output: () => string; spawnError: () => Error | undefined }

const devServerTimeoutMs = 90_000

async function waitForDevServer(
  child: ChildProcess,
  port: number,
  state: ServerState
): Promise<void> {
  const deadline = Date.now() + devServerTimeoutMs
  while (Date.now() < deadline) {
    const spawnError = state.spawnError()
    if (spawnError != null) throw spawnError
    if (child.exitCode != null || child.signalCode != null) {
      throw new Error(
        `Ardo server exited before listening (code ${child.exitCode ?? child.signalCode}).\n${state.output()}`
      )
    }
    if (await isPortReady(port)) return
    await delay(200)
  }
  throw new Error(
    `Ardo server did not listen on port ${port} within ${devServerTimeoutMs} ms.\n${state.output()}`
  )
}

function signalDevServer(child: ChildProcess, signal: NodeJS.Signals): void {
  if (child.pid == null || child.exitCode != null || child.signalCode != null) return
  try {
    if (process.platform === "win32") child.kill(signal)
    else process.kill(-child.pid, signal)
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "ESRCH")) throw error
  }
}

function waitForChildExit(child: ChildProcess, timeoutMs: number): Promise<boolean> {
  if (child.exitCode != null || child.signalCode != null) return Promise.resolve(true)
  return new Promise((resolve) => {
    const onExit = () => {
      clearTimeout(timer)
      resolve(true)
    }
    const timer = setTimeout(() => {
      child.off("exit", onExit)
      resolve(false)
    }, timeoutMs)
    child.once("exit", onExit)
  })
}

async function stopDevServer(child: ChildProcess): Promise<void> {
  if (child.pid == null || child.exitCode != null || child.signalCode != null) return
  signalDevServer(child, "SIGTERM")
  if (await waitForChildExit(child, 5000)) return
  signalDevServer(child, "SIGKILL")
  if (!(await waitForChildExit(child, 5000))) {
    throw new Error("Ardo server process did not stop after SIGKILL")
  }
}

/**
 * Vite checks a port before binding it by listening briefly on the wildcard addresses
 * (`isPortAvailable` in `httpServerStart`). A TCP probe of 127.0.0.1 can connect to that
 * short-lived listener, so "ready" may come just before the real server binds. A refused
 * connection reached no HTTP server, so retrying it never repeats the first request.
 */
async function fetchOnceListening(url: string, timeoutMs = 30_000): Promise<Response> {
  const deadline = Date.now() + timeoutMs
  for (;;) {
    try {
      return await fetch(url, { signal: AbortSignal.timeout(60_000) })
    } catch (error) {
      const code = (error as { cause?: { code?: unknown } }).cause?.code
      if (code !== "ECONNREFUSED" || Date.now() > deadline) throw error
      await delay(100)
    }
  }
}

type ServerExpectation = {
  afterFirstResponse?: (context: { origin: string; html: string }) => Promise<void>
  title?: string
  responseHeader?: { name: string; value: string }
  pathname?: string
  contains?: string
  args?: string[]
  pages?: Array<{ pathname: string; contains: string[] }>
  /** Requests that must answer with this redirect status and `Location`, unfollowed. */
  redirects?: Array<{ pathname: string; status: number; location: string }>
}

async function assertServerSSR(
  consumer: string,
  command: "dev" | "preview",
  expected?: ServerExpectation
): Promise<void> {
  const port = await getAvailablePort()
  let serverOutput = ""
  let spawnError: Error | undefined
  let failure: unknown
  const child = spawn(
    "pnpm",
    [
      "--config.verifyDepsBeforeRun=false",
      "exec",
      "ardo",
      command,
      "--host",
      devHost,
      "--port",
      String(port),
      "--strictPort",
      ...(expected?.args ?? []),
    ],
    {
      cwd: consumer,
      detached: process.platform !== "win32",
      env: { ...process.env, CI: "true" },
      stdio: ["ignore", "pipe", "pipe"],
    }
  )
  const appendOutput = (chunk: Buffer) => {
    serverOutput = (serverOutput + chunk.toString()).slice(-12_000)
  }
  child.once("error", (error) => {
    spawnError = error
  })
  child.stdout?.on("data", appendOutput)
  child.stderr?.on("data", appendOutput)

  try {
    await waitForDevServer(child, port, {
      output: () => serverOutput,
      spawnError: () => spawnError,
    })
    await assertServerResponses(`http://${devHost}:${port}`, expected)
  } catch (error) {
    failure = error
  } finally {
    await stopDevServer(child)
  }

  if (failure != null) {
    throw new Error(
      [
        failure instanceof Error ? (failure.stack ?? failure.message) : String(failure),
        serverOutput.length === 0 ? "" : `Ardo ${command} output (tail):\n${serverOutput}`,
      ]
        .filter(Boolean)
        .join("\n\n"),
      { cause: failure }
    )
  }
}

async function assertServerResponses(origin: string, expected?: ServerExpectation): Promise<void> {
  // The TCP readiness probe in waitForDevServer avoids consuming the first HTTP request, which
  // must exercise the project's initial dev SSR dependency graph. The probe can
  // still succeed before Ardo listens, so the request retries refused connections.
  const response = await fetchOnceListening(`${origin}${expected?.pathname ?? "/"}`)
  const html = await response.text()
  expect(response.status, `First server response: ${html.slice(0, 2000)}`).toBe(200)
  const normalizedHtml = html.replaceAll(/<!--.*?-->/gs, "")
  expect(normalizedHtml).toContain(expected?.contains ?? "Count: 0")
  if (expected?.title != null) expect(normalizedHtml).toContain(expected.title)
  if (expected?.responseHeader != null) {
    expect(response.headers.get(expected.responseHeader.name)).toBe(expected.responseHeader.value)
  }
  await expected?.afterFirstResponse?.({ origin, html })

  for (const page of expected?.pages ?? []) {
    const pageResponse = await fetch(`${origin}${page.pathname}`, {
      signal: AbortSignal.timeout(60_000),
    })
    const pageHtml = await pageResponse.text()
    expect(pageResponse.status, `${page.pathname}: ${pageHtml.slice(0, 2000)}`).toBe(200)
    for (const content of page.contains) expect(pageHtml).toContain(content)
  }
  for (const redirect of expected?.redirects ?? []) {
    const redirectResponse = await fetch(`${origin}${redirect.pathname}`, {
      redirect: "manual",
      signal: AbortSignal.timeout(60_000),
    })
    expect(redirectResponse.status, redirect.pathname).toBe(redirect.status)
    expect(redirectResponse.headers.get("location"), redirect.pathname).toBe(redirect.location)
  }
}

export async function assertDevSSR(consumer: string, expected?: ServerExpectation): Promise<void> {
  await assertServerSSR(consumer, "dev", expected)
}

export async function assertPreviewSSR(
  consumer: string,
  pathname: string | ServerExpectation,
  args: string[] = []
): Promise<void> {
  await assertServerSSR(
    consumer,
    "preview",
    typeof pathname === "string" ? { pathname, args } : pathname
  )
}
