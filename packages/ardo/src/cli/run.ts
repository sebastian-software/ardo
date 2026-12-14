import { realpathSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { inspect } from "node:util"

import { suggestOptionName } from "../config/option-keys"
import { runAddCommand } from "./add"
import { runCheckCommand } from "./check"
import { runLintCommand } from "./lint"
import { getPreviewHelp, startPreview } from "./preview"
import { CliUsageError, helpColumns, UnknownOptionError, unknownOption } from "./usage"
import { runVersionCommand } from "./version-command"
import { prepareProjectConfig } from "./project-config"
import { canNotifyUpdates, createCliServices, trackingNotice, type CliServices } from "./services"
import { type ProjectConfigPreparer, resolveArdoVersion, runViteCommand } from "./vite-command"

export type CliOutcome = { type: "exit"; code: number } | { type: "signal"; signal: NodeJS.Signals }

type RunCliOptions = {
  cwd?: string
  stdout?: Pick<NodeJS.WriteStream, "write">
  stderr?: Pick<NodeJS.WriteStream, "write"> & { isTTY?: boolean }
  runVite?: typeof runViteCommand
  startPreview?: (args: readonly string[], cwd: string) => Promise<unknown>
  prepareProjectConfig?: ProjectConfigPreparer
  services?: CliServices
}

type CliRuntime = {
  cwd: string
  stdout: Pick<NodeJS.WriteStream, "write">
  stderr: Pick<NodeJS.WriteStream, "write"> & { isTTY?: boolean }
  runVite: typeof runViteCommand
  startPreview: (args: readonly string[], cwd: string) => Promise<unknown>
  prepareProjectConfig: ProjectConfigPreparer
  services?: CliServices
}

type CliCommand = "build" | "dev" | "preview" | "version"

const commands = {
  dev: "Start the development server",
  build: "Build the site into static HTML",
  preview: "Preview the built site",
  check: "Check the config, route tree, and page sources",
  lint: "Report opt-in authoring rules for pages",
  add: "List or print agent recipes for common changes",
  version: "Archive the current documentation version",
  telemetry: "Manage optional CLI usage reporting",
  "update-check": "Check for a newer stable Ardo release",
}

const help = `Usage: ardo <command> [root] [options]

Commands:
${helpColumns(Object.entries(commands))}

Run "ardo <command> --help" for command options.
`

export async function runCli(
  args: readonly string[],
  options: RunCliOptions = {}
): Promise<CliOutcome> {
  const command = args[0] ?? ""
  const commandArgs = args.slice(1)
  const projectConfigPreparer = options.prepareProjectConfig ?? prepareProjectConfig
  const runtime: CliRuntime = {
    cwd: options.cwd ?? process.cwd(),
    stdout: options.stdout ?? process.stdout,
    stderr: options.stderr ?? process.stderr,
    runVite: options.runVite ?? runViteCommand,
    startPreview:
      options.startPreview ??
      (async (previewArgs, cwd) =>
        startPreview(previewArgs, cwd, {
          prepareProjectConfig: projectConfigPreparer,
        })),
    prepareProjectConfig: projectConfigPreparer,
    services: options.services,
  }

  if (
    command === "" ||
    command === "--help" ||
    command === "-h" ||
    command === "--version" ||
    command === "-v"
  ) {
    return runGlobalCommand(command, runtime.stdout)
  }

  if (command === "add") return { type: "exit", code: runAddCommand(commandArgs, runtime) }
  if (command === "telemetry") return runTelemetryCommand(commandArgs, runtime)
  if (command === "update-check") return runUpdateCommand(commandArgs, runtime)
  if (command === "check") return runCheckCommand(commandArgs, runtime)
  if (command === "lint") return runLintCommand(commandArgs, runtime)

  const commandHandlers = new Map<string, CliCommand>([
    ["dev", "dev"],
    ["build", "build"],
    ["preview", "preview"],
    ["version", "version"],
  ])
  const handler = commandHandlers.get(command)
  return handler == null
    ? runUnknownCommand(command, runtime.stderr)
    : runKnownCommand(handler, commandArgs, runtime)
}

async function runKnownCommand(
  command: CliCommand,
  args: readonly string[],
  runtime: CliRuntime
): Promise<CliOutcome> {
  if (command === "version") return runVersionCommand(args, runtime)
  try {
    if (!args.includes("--help") && !args.includes("-h")) {
      await prepareCliServices(command, args, runtime).catch(() => null)
    }
    if (command === "preview") return await runPreviewCommand(args, runtime)
    const result = await runtime.runVite(command, args, {
      cwd: runtime.cwd,
      prepareProjectConfig: runtime.prepareProjectConfig,
    })
    return { type: "exit", code: result.code }
  } catch (error) {
    if (error instanceof UnknownOptionError) {
      runtime.stderr.write(`${error.message}\n`)
      return { type: "exit", code: 2 }
    }
    runtime.stderr.write(`Ardo ${command} failed: ${errorMessage(error)}\n`)
    if (args.includes("--debug")) runtime.stderr.write(`${inspect(error)}\n`)
    return { type: "exit", code: error instanceof CliUsageError ? 2 : 1 }
  }
}

async function prepareCliServices(
  command: Exclude<CliCommand, "version">,
  args: readonly string[],
  runtime: CliRuntime
): Promise<void> {
  try {
    await runtime.services?.recordInvocation(command)
    if (canNotifyUpdates(args, runtime.stderr.isTTY)) {
      const result = await runtime.services?.checkForUpdates()
      if (result?.ok && result.value) {
        runtime.stderr.write(
          `\nArdo ${result.value.latestVersion} is available.\n${result.value.releaseUrl}\nUpdate the ardo dependency with your package manager.\n`
        )
      }
    }
  } finally {
    // Finish the SDK work before entering a long-lived dev/preview server.
    await runtime.services?.complete()
  }
}

const telemetryHelp = `Usage: ardo telemetry <status|preview|enable|disable|delete>

${trackingNotice}

${helpColumns([
  ["status", "Show consent and effective collection restrictions as JSON"],
  ["preview", "Show unsent payloads without reporting credentials as JSON"],
  ["enable --yes", "Explicitly consent to the reporting described above"],
  ["disable", "Withdraw consent and discard unsent usage"],
  ["delete", "Disable reporting and queue deletion of previously sent data"],
])}

Offline mode (ARDO_OFFLINE=1) prevents delivery, including deletion.
CI reporting is disabled. Settings apply to the current local/CI profile.
`

const telemetryActions = {
  status: (services: CliServices) => services.status(),
  preview: (services: CliServices) => services.preview(),
  enable: (services: CliServices) => services.enableReporting({ consent: "informed" }),
  disable: (services: CliServices) => services.withdrawReporting(),
  delete: (services: CliServices) => services.deleteReporting(),
}

async function runTelemetryCommand(
  args: readonly string[],
  runtime: CliRuntime
): Promise<CliOutcome> {
  if (args.length === 0 || args[0] === "--help" || args[0] === "-h") {
    runtime.stdout.write(telemetryHelp)
    return { type: "exit", code: 0 }
  }
  const usageError = telemetryUsageError(args)
  if (usageError != null) {
    runtime.stderr.write(usageError)
    return { type: "exit", code: 2 }
  }
  try {
    if (!runtime.services) throw new Error("CLI services are unavailable")
    if (args[0] === "enable") runtime.stderr.write(`${trackingNotice}\n\n`)
    const status = await telemetryActions[args[0] as keyof typeof telemetryActions](
      runtime.services
    )
    runtime.stdout.write(`${JSON.stringify(status, null, 2)}\n`)
    return { type: "exit", code: 0 }
  } catch (error) {
    runtime.stderr.write(`Ardo telemetry failed: ${errorMessage(error)}\n`)
    return { type: "exit", code: 1 }
  }
}

function telemetryUsageError([action, ...flags]: readonly string[]): string | undefined {
  const invalidFlag = [action, ...flags].find(
    (flag) => flag?.startsWith("-") && (action !== "enable" || flag !== "--yes")
  )
  if (invalidFlag != null) {
    return `${unknownOption(invalidFlag, action === "enable" ? ["yes"] : ["help"]).message}\n`
  }
  if (
    !Object.hasOwn(telemetryActions, action ?? "") ||
    (action === "enable" ? flags.join() !== "--yes" : flags.length > 0)
  ) {
    return telemetryHelp
  }
  return undefined
}

async function runUpdateCommand(args: readonly string[], runtime: CliRuntime): Promise<CliOutcome> {
  if (args[0] === "--help" || args[0] === "-h") {
    runtime.stdout.write(
      "Usage: ardo update-check\n\nChecks public release metadata without usage reporting.\nDisable checks with ARDO_UPDATE_CHECK=0; disable networking with ARDO_OFFLINE=1.\n"
    )
    return { type: "exit", code: 0 }
  }
  if (args.length > 0) {
    const invalidFlag = args.find((flag) => flag.startsWith("-"))
    runtime.stderr.write(
      invalidFlag == null
        ? "Usage: ardo update-check\n"
        : `${unknownOption(invalidFlag, ["help"]).message}\n`
    )
    return { type: "exit", code: 2 }
  }
  try {
    const release = await runtime.services?.checkForUpdates()
    if (!release?.ok) throw new Error("Update check unavailable")
    runtime.stdout.write(`${JSON.stringify(release.value ?? null, null, 2)}\n`)
    return { type: "exit", code: 0 }
  } catch {
    runtime.stderr.write("Ardo update information is temporarily unavailable.\n")
    return { type: "exit", code: 1 }
  } finally {
    await runtime.services?.complete()
  }
}

async function runPreviewCommand(
  args: readonly string[],
  runtime: CliRuntime
): Promise<CliOutcome> {
  if (args.includes("--help") || args.includes("-h")) {
    runtime.stdout.write(getPreviewHelp())
    return { type: "exit", code: 0 }
  }

  try {
    await runtime.startPreview(args, runtime.cwd)
    return { type: "exit", code: 0 }
  } catch (error) {
    if (error instanceof UnknownOptionError) throw error
    const code = error instanceof CliUsageError ? 2 : 1
    runtime.stderr.write(`Ardo preview failed: ${errorMessage(error)}\n`)
    return { type: "exit", code }
  }
}

function runGlobalCommand(command: string, stdout: Pick<NodeJS.WriteStream, "write">): CliOutcome {
  if (command === "--version" || command === "-v") {
    stdout.write(`${resolveArdoVersion()}\n`)
  } else {
    stdout.write(help)
  }
  return { type: "exit", code: 0 }
}

function runUnknownCommand(command: string, stderr: Pick<NodeJS.WriteStream, "write">): CliOutcome {
  if (command.startsWith("-")) {
    stderr.write(`${unknownOption(command, ["help", "version"]).message}\n`)
    return { type: "exit", code: 2 }
  }
  stderr.write(`Unknown command "${command}".`)
  if (command === "init" || command === "create") {
    stderr.write(
      "\nAsk your coding agent: Set up Ardo in this repository following https://ardo-docs.dev/agent.md.\nGetting Started: https://ardo-docs.dev/v6/en/guide/getting-started/\n"
    )
  } else {
    const suggestion = suggestOptionName(command, Object.keys(commands))
    if (suggestion != null) stderr.write(` Did you mean "${suggestion}"?`)
    stderr.write('\nRun "ardo --help" to list commands.\n')
  }
  return { type: "exit", code: 2 }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export function isCliEntrypoint(moduleUrl: string, argvPath: string | undefined): boolean {
  if (argvPath == null) return false

  try {
    return realpathSync(fileURLToPath(moduleUrl)) === realpathSync(path.resolve(argvPath))
  } catch {
    return false
  }
}

export function runCliEntrypoint(args: readonly string[]): void {
  void runCli(args, { services: createCliServices({ version: resolveArdoVersion() }) })
    .then((outcome) => {
      if (outcome.type === "signal") {
        process.kill(process.pid, outcome.signal)
      } else {
        process.exitCode = outcome.code
      }
    })
    .catch((error: unknown) => {
      process.stderr.write(`Ardo failed: ${errorMessage(error)}\n`)
      process.exitCode = 1
    })
}

export function isDirectCliInvocation(moduleUrl: string, argvPath = process.argv[1]): boolean {
  return isCliEntrypoint(moduleUrl, argvPath)
}
