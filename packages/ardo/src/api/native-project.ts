import { connectNativeCompiler, loadNativeCompiler, type NativeCompiler } from "./native-compiler"

import type { ChildProcess } from "node:child_process"

import path from "node:path"

import type {
  NativeApiDocsConfig,
  NativeApiDocsResult,
  NativeApiExtraction,
  NativeApiFileChanges,
} from "./types"

import { resolveGeneratedDocsDirectory } from "../generated-docs"
import { writeDeclarationProject } from "./generator"
import { extractNativeDeclarations, updateDocumentationSnapshot } from "./native-snapshot"
import { entryPointFiles, mapEntryPointFiles } from "./entry-points"

export { NativeCompilerError } from "./native-snapshot"

/** One running compiler child with the snapshot it currently holds. */
type CompilerSession = {
  client: typeof NativeCompiler
  api: NativeCompiler.API
  snapshot?: NativeCompiler.Snapshot
  /** Rejects once the compiler child exits while the session is still in use. */
  exited: Promise<never>
  /** Whether the child or its stdio connection is gone. */
  isGone: () => boolean
  /** Set before an intentional shutdown, whose exit is expected. */
  closing: boolean
}

const EXIT_MESSAGE = "[ardo:api] The native TypeScript compiler exited unexpectedly"

/** One native compiler session, shared by initial generation and subsequent updates. */
export class NativeApiProject {
  private readonly config: NativeApiDocsConfig
  private readonly root: string
  private session?: CompilerSession
  private tail: Promise<unknown> = Promise.resolve()
  private closing = false
  private closePromise?: Promise<void>
  private invalidateNext = false

  constructor(config: NativeApiDocsConfig) {
    if (entryPointFiles(config.entryPoints).length === 0)
      throw new Error("[ardo:api] At least one source entry point is required.")
    this.config = {
      ...config,
      tsconfig: path.resolve(config.tsconfig),
      entryPoints: mapEntryPointFiles(config.entryPoints, (file) => path.resolve(file)),
    }
    this.root = path.dirname(this.config.tsconfig)
  }

  async extract(changes: NativeApiFileChanges = {}): Promise<NativeApiExtraction> {
    return this.enqueue(async (session) => this.extractSnapshot(session, changes))
  }

  async generate(
    routesDir: string,
    changes: NativeApiFileChanges = {}
  ): Promise<NativeApiDocsResult> {
    resolveGeneratedDocsDirectory(routesDir, this.config.out ?? "api-reference", "api.out")
    return this.enqueue(async (session) => {
      const project = await this.extractSnapshot(session, changes)
      const result = await writeDeclarationProject(project, this.config, routesDir)
      return { ...result, watchFiles: project.watchFiles }
    })
  }

  /** Wait for queued operations, dispose snapshots, and terminate the native child. */
  async close(): Promise<void> {
    this.closing = true
    this.closePromise ??= this.dispose()
    await this.closePromise
  }

  private async dispose(): Promise<void> {
    await this.tail
    const session = this.session
    this.session = undefined
    if (session == null) return
    // A compiler that already died has nothing left to dispose.
    if (session.isGone()) {
      discardSession(session)
      return
    }
    session.closing = true
    try {
      await session.snapshot?.dispose()
    } finally {
      await session.api.close()
    }
  }

  private async enqueue<T>(operation: (session: CompilerSession) => Promise<T>): Promise<T> {
    if (this.closing) throw new Error("[ardo:api] Native API project is closed.")
    const result = this.tail.then(async () => this.run(operation))
    this.tail = result.catch(() => {
      this.invalidateNext = true
    })
    return result
  }

  /**
   * The client does not reject requests that are pending when the compiler dies, so each
   * operation also ends when the child exits. The dead session is dropped, and the next
   * operation starts a new compiler.
   */
  private async run<T>(operation: (session: CompilerSession) => Promise<T>): Promise<T> {
    const session = await this.connect()
    try {
      return await Promise.race([operation(session), session.exited])
    } catch (error) {
      if (!session.isGone()) throw error
      if (this.session === session) this.session = undefined
      discardSession(session)
      throw compilerExitError(error)
    }
  }

  private async connect(): Promise<CompilerSession> {
    if (this.session != null) return this.session
    const client = await loadNativeCompiler()
    const api = new client.API({ cwd: this.root })
    let child: ChildProcess | undefined
    try {
      child = await connectNativeCompiler(api)
    } catch (error) {
      await api.close().catch(() => null)
      throw error
    }
    const session: CompilerSession = {
      client,
      api,
      closing: false,
      isGone: () => child != null && isCompilerGone(child),
      exited: new Promise<never>((_resolve, reject) => {
        child?.once("exit", (code, signal) => {
          if (!session.closing) reject(compilerExitError(undefined, { code, signal }))
        })
      }),
    }
    // Between operations nothing awaits the exit.
    session.exited.catch(() => null)
    this.session = session
    return session
  }

  private async extractSnapshot(
    session: CompilerSession,
    changes: NativeApiFileChanges
  ): Promise<NativeApiExtraction> {
    session.snapshot = await updateDocumentationSnapshot(session.api, session.snapshot, {
      configPath: this.config.tsconfig,
      changes: { ...changes, invalidateAll: changes.invalidateAll === true || this.invalidateNext },
    })
    this.invalidateNext = false
    const program = session.snapshot.getConfiguredProject(this.config.tsconfig)?.program
    if (program == null)
      throw new Error(`[ardo:api] Could not open project ${this.config.tsconfig}.`)
    return extractNativeDeclarations(program, this.config, session.client)
  }
}

function isCompilerGone(child: ChildProcess): boolean {
  return (
    child.exitCode != null ||
    child.signalCode != null ||
    child.stdin?.destroyed === true ||
    child.stdout?.destroyed === true ||
    child.stdout?.readableEnded === true
  )
}

/** Releases the client of a dead compiler without waiting for answers that never come. */
function discardSession(session: CompilerSession): void {
  session.closing = true
  void session.api.close().catch(() => null)
}

function compilerExitError(
  cause: unknown,
  status?: { code: number | null; signal: NodeJS.Signals | null }
): Error {
  if (cause instanceof Error && cause.message.startsWith(EXIT_MESSAGE)) return cause
  const reason =
    status?.signal != null
      ? ` (signal ${status.signal})`
      : status?.code != null
        ? ` (exit code ${status.code})`
        : ""
  return new Error(
    `${EXIT_MESSAGE}${reason}. The next API update starts a new compiler.`,
    cause == null ? undefined : { cause }
  )
}

/** Generate once and always dispose the native compiler session. */
export async function generateNativeDocs(
  config: NativeApiDocsConfig,
  routesDir: string
): Promise<NativeApiDocsResult> {
  const project = new NativeApiProject(config)
  try {
    return await project.generate(routesDir)
  } finally {
    await project.close()
  }
}
