import { readFileSync } from "node:fs"
import path from "node:path"
import { createBuilder, createServer, type InlineConfig, type LogLevel } from "vite"

import { type ContentError, isContentError } from "../markdown/content-error"
import { resolveSnapshotRestore, restoreVersionSnapshots } from "./version-snapshots"
import { configLoadError, prepareProjectConfig } from "./project-config"
import { createProjectConfigLogger } from "./project-logger"
import { CliUsageError, helpColumns, parseCliArgs } from "./usage"

export type ViteCommand = "build" | "dev"

export type ProjectConfigPreparer = (
  root: string,
  explicitVitePath?: string
) => Promise<string> | string

export type ViteCommandOptions = {
  cwd: string
  prepareProjectConfig?: ProjectConfigPreparer
}

/** Resolves when the command is done: after a build, or when the dev server closes. */
export type ViteCommandResult = { code: number }

export { CliUsageError as ViteUsageError } from "./usage"

type ParsedViteArguments = {
  root: string
  config?: string
  inline: InlineConfig
  help: boolean
  snapshots?: string
  verbose?: true
}

const commonOptions = {
  clearScreen: { type: "boolean" },
  config: { type: "string", short: "c" },
  debug: { type: "boolean" },
  help: { type: "boolean", short: "h" },
  logLevel: { type: "string", short: "l" },
  mode: { type: "string", short: "m" },
} as const

const devOptions = {
  ...commonOptions,
  cors: { type: "boolean" },
  force: { type: "boolean" },
  host: { type: "string" },
  open: { type: "string" },
  port: { type: "string", short: "p" },
  strictPort: { type: "boolean" },
} as const

const buildOptions = {
  ...commonOptions,
  emptyOutDir: { type: "boolean" },
  minify: { type: "boolean" },
  sourcemap: { type: "boolean" },
  snapshots: { type: "string" },
  verbose: { type: "boolean" },
} as const

const commonHelp: Array<[string, string]> = [
  ["--config, -c <file>", "Use a Vite config file"],
  ["--logLevel, -l <lvl>", "info | warn | error | silent"],
  ["--clearScreen", "Clear the screen before logging"],
  ["--debug", "Show underlying error stacks"],
  ["--help, -h", "Show this help"],
]

const helpText: Record<ViteCommand, string> = {
  build: `Usage: ardo build [root] [options]

Builds the site into static HTML under <outDir>/client (default: build/client).

Options:
${helpColumns([
  ["--mode, -m <mode>", "Set the Vite mode (default: production)"],
  ["--minify / --no-minify", "Enable or disable minification"],
  ["--emptyOutDir / --no-emptyOutDir", "Clear or retain existing output files (default: clear)"],
  ["--sourcemap", "Emit source maps for the client build"],
  ["--snapshots <dir>", "Restore older versions into the client build"],
  ["--verbose", "Show Vite build progress and chunk sizes"],
  ...commonHelp,
])}
`,
  dev: `Usage: ardo dev [root] [options]

Starts the development server.

Options:
${helpColumns([
  ["--host [host]", "Bind to a host (default: localhost)"],
  ["--port, -p <port>", "Port to listen on (default: 5173)"],
  ["--strictPort", "Exit if the selected port is already in use"],
  ["--open [path]", "Open the site in a browser"],
  ["--force", "Re-bundle dependencies"],
  ["--cors", "Enable CORS"],
  ["--mode, -m <mode>", "Set the Vite mode (default: development)"],
  ...commonHelp,
])}
`,
}

export function getViteCommandHelp(command: ViteCommand): string {
  return helpText[command]
}

/** Run `ardo build` or `ardo dev` with Vite in this process. */
export async function runViteCommand(
  command: ViteCommand,
  args: readonly string[],
  options: ViteCommandOptions
): Promise<ViteCommandResult> {
  const parsed = parseViteArguments(command, args, options.cwd)
  const start = performance.now()
  if (parsed.help) {
    process.stdout.write(getViteCommandHelp(command))
    return { code: 0 }
  }
  const explicitVitePath =
    parsed.config == null ? undefined : path.resolve(parsed.root, parsed.config)
  const configFile = await (options.prepareProjectConfig ?? prepareProjectConfig)(
    parsed.root,
    explicitVitePath
  )
  const quietBuild = command === "build" && parsed.verbose !== true
  const inline: InlineConfig = {
    ...parsed.inline,
    // Vite's native reporter reads this level directly. Ardo and plugin logs still
    // use the custom logger at the level the caller selected.
    ...(quietBuild && (parsed.inline.logLevel == null || parsed.inline.logLevel === "info")
      ? { logLevel: "warn" }
      : {}),
    root: parsed.root,
    configFile,
    customLogger: createProjectConfigLogger(configFile, parsed.inline, {
      quietBuild,
    }),
  }

  return command === "build" ? buildProject(inline, parsed, start) : startDevServer(inline)
}

async function buildProject(
  inline: InlineConfig,
  { root, snapshots }: ParsedViteArguments,
  start: number
): Promise<ViteCommandResult> {
  const builder = await createBuilder(inline).catch((error: unknown) => {
    throw configLoadError(error)
  })
  const restoration =
    snapshots == null ? undefined : await resolveSnapshotRestore(builder, snapshots)
  try {
    await builder.buildApp()
  } catch (error) {
    const errors = viteBuildErrors(error)
    if (!errors.every((cause): cause is ContentError => isContentError(cause))) throw error
    const messages = errors.map(
      ({ loc, frame, message }) =>
        `${path.relative(root, loc.file)}:${loc.line}:${loc.column + 1} ${message}\n${frame}`
    )
    throw new Error([...new Set(messages)].join("\n"), { cause: error })
  }
  if (restoration != null) await restoreVersionSnapshots(restoration)
  const output = path.resolve(root, builder.environments.client.config.build.outDir)
  const duration = Math.round(performance.now() - start)
  builder.config.logger.info(
    `[ardo] Built in ${duration} ms. Output: ${path.relative(root, output) || "."}`
  )
  return { code: 0 }
}

/** Rolldown's aggregate message embeds stacks, while its individual errors retain source fields. */
export function viteBuildErrors(error: unknown): unknown[] {
  if (
    error instanceof Error &&
    "errors" in error &&
    Array.isArray(error.errors) &&
    error.errors.length > 0
  ) {
    return error.errors as unknown[]
  }
  return [error]
}

/** Serve until the dev server closes, for example through its `q` shortcut. */
async function startDevServer(inline: InlineConfig): Promise<ViteCommandResult> {
  const server = await createServer(inline).catch((error: unknown) => {
    throw configLoadError(error)
  })
  await server.listen()
  server.printUrls()
  server.bindCLIShortcuts({ print: true })
  return new Promise((resolve) => {
    server.httpServer?.once("close", () => {
      resolve({ code: 0 })
    })
  })
}

export function parseViteArguments(
  command: ViteCommand,
  args: readonly string[],
  cwd: string
): ParsedViteArguments {
  const normalized = normalizeOptionalValues(args, ["--host", "--open"])
  const parsed = parseCliArgs(
    {
      args: normalized,
      allowPositionals: true,
      allowNegative: true,
      strict: true,
      options: command === "dev" ? devOptions : buildOptions,
    },
    command === "dev"
      ? { command: "build", names: Object.keys(buildOptions) }
      : { command: "dev", names: Object.keys(devOptions) }
  )
  if (parsed.positionals.length > 1) {
    throw new CliUsageError(
      `Expected at most one project root, received: ${parsed.positionals.join(" ")}`
    )
  }
  const values = parsed.values as Record<string, boolean | string | undefined>
  const inline: InlineConfig = {
    ...defined("mode", stringValue(values.mode)),
    ...defined("clearScreen", booleanValue(values.clearScreen)),
    ...defined("logLevel", parseLogLevel(values.logLevel)),
  }
  if (command === "dev") {
    inline.server = {
      ...defined("host", optionalValue(values.host)),
      ...defined("port", parsePort(values.port)),
      ...defined("strictPort", booleanValue(values.strictPort)),
      ...defined("open", optionalValue(values.open)),
      ...defined("cors", booleanValue(values.cors)),
    }
    if (values.force === true) inline.optimizeDeps = { force: true }
  } else {
    inline.build = {
      ...defined("emptyOutDir", booleanValue(values.emptyOutDir)),
      ...defined("minify", booleanValue(values.minify)),
      ...defined("sourcemap", booleanValue(values.sourcemap)),
    }
  }
  return {
    root: path.resolve(cwd, parsed.positionals[0] ?? "."),
    config: stringValue(values.config),
    inline,
    help: values.help === true,
    ...(values.snapshots === undefined ? {} : { snapshots: stringValue(values.snapshots) }),
    ...(values.verbose === true ? { verbose: true } : {}),
  }
}

export function resolveArdoVersion(): string {
  const packageJsonPath = new URL(import.meta.resolve("ardo/package.json"))
  const packageJson: unknown = JSON.parse(readFileSync(packageJsonPath, "utf8"))
  if (typeof packageJson !== "object" || packageJson === null || !("version" in packageJson)) {
    return "unknown"
  }
  return typeof packageJson.version === "string" ? packageJson.version : "unknown"
}

/** `--host` and `--open` take an optional value; a bare flag means `true`. */
function normalizeOptionalValues(args: readonly string[], names: string[]): string[] {
  const result: string[] = []
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index] ?? ""
    const next = args[index + 1]
    if (names.includes(argument) && (next == null || next.startsWith("-"))) {
      result.push(`${argument}=true`)
    } else {
      result.push(argument)
    }
  }
  return result
}

function stringValue(value: boolean | string | undefined): string | undefined {
  return typeof value === "string" ? value : undefined
}

function booleanValue(value: boolean | string | undefined): boolean | undefined {
  return typeof value === "boolean" ? value : undefined
}

function optionalValue(value: boolean | string | undefined): boolean | string | undefined {
  if (value === "true") return true
  return value
}

function parsePort(value: boolean | string | undefined): number | undefined {
  if (typeof value !== "string") return undefined
  const port = Number(value)
  if (!Number.isInteger(port) || port < 0 || port > 65_535) {
    throw new CliUsageError(`Invalid port: ${value}`)
  }
  return port
}

function parseLogLevel(value: boolean | string | undefined): LogLevel | undefined {
  if (value == null) return undefined
  if (value === "info" || value === "warn" || value === "error" || value === "silent") return value
  throw new CliUsageError(`Invalid log level: ${String(value)}`)
}

function defined<TKey extends string, TValue>(
  key: TKey,
  value: TValue | undefined
): Partial<Record<TKey, TValue>> {
  return value === undefined ? {} : ({ [key]: value } as Record<TKey, TValue>)
}
