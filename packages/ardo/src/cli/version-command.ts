import path from "node:path"
import { resolveConfig } from "vite"

import { readArdoProjectState } from "../vite/project-state"
import { assertSeparateSnapshotDirectory } from "./snapshot-files"
import { configLoadError } from "./project-config"
import { suggestOptionName } from "../config/option-keys"
import type { CliOutcome } from "./run"
import { helpColumns, parseCliArgs, UnknownOptionError } from "./usage"
import { createProjectConfigLogger } from "./project-logger"
import type { ProjectConfigPreparer } from "./vite-command"
import {
  captureVersionSnapshot,
  defaultSnapshotsDir,
  snapshotVersionFolders,
} from "./version-snapshots"

const help = `Usage: ardo version snapshot <id> [root] [options]

Archive the current built version. Build the site once with that version active first.

Options:
${helpColumns([
  ["--snapshots <dir>", "Save snapshots here (default: version-snapshots)"],
  ["--config, -c <file>", "Use a Vite config file"],
  ["--mode, -m <mode>", "Set the Vite mode (default: production)"],
  ["--help, -h", "Show this help"],
])}
`

type Runtime = {
  cwd: string
  stdout: Pick<NodeJS.WriteStream, "write">
  stderr: Pick<NodeJS.WriteStream, "write">
  prepareProjectConfig: ProjectConfigPreparer
}

function parseArguments(args: readonly string[]) {
  const { positionals, values } = parseCliArgs({
    args: [...args],
    allowPositionals: true,
    options: {
      snapshots: { type: "string" },
      config: { type: "string", short: "c" },
      mode: { type: "string", short: "m" },
      help: { type: "boolean", short: "h" },
    },
  })
  if (values.help === true) return
  const [action, id, root, ...extra] = positionals
  if (action !== "snapshot") {
    const suggestion = suggestOptionName(action ?? "", ["snapshot"])
    throw new Error(
      `Unknown version command "${action ?? ""}".${suggestion == null ? "" : ` Did you mean "${suggestion}"?`}`
    )
  }
  if (id == null || id.trim() === "" || extra.length > 0)
    throw new Error("Expected a version id and optional project root.")
  if (values.snapshots === "") throw new Error("--snapshots needs a directory.")
  return { id, root, ...values }
}

export async function runVersionCommand(
  args: readonly string[],
  runtime: Runtime
): Promise<CliOutcome> {
  let parsed
  try {
    parsed = args.length === 0 ? undefined : parseArguments(args)
  } catch (error) {
    runtime.stderr.write(
      error instanceof UnknownOptionError
        ? `${error.message}\n`
        : `Ardo version failed: ${error instanceof Error ? error.message : String(error)}\n\n${help}`
    )
    return { type: "exit", code: 2 }
  }
  if (parsed == null) {
    runtime.stdout.write(help)
    return { type: "exit", code: 0 }
  }
  try {
    const archive = await snapshotProject(runtime, parsed)
    runtime.stdout.write(`Saved snapshot for "${parsed.id}" to ${archive}.\n`)
    return { type: "exit", code: 0 }
  } catch (error) {
    runtime.stderr.write(
      `Ardo version snapshot failed: ${error instanceof Error ? error.message : String(error)}\n`
    )
    return { type: "exit", code: 1 }
  }
}

async function snapshotProject(
  runtime: Runtime,
  parsed: NonNullable<ReturnType<typeof parseArguments>>
) {
  const root = path.resolve(runtime.cwd, parsed.root ?? ".")
  const configFile = await runtime.prepareProjectConfig(
    root,
    parsed.config == null ? undefined : path.resolve(root, parsed.config)
  )
  const viteConfig = await resolveConfig(
    { root, configFile, mode: parsed.mode, customLogger: createProjectConfigLogger(configFile) },
    "build",
    "production",
    "production"
  ).catch((error: unknown) => {
    throw configLoadError(error)
  })
  const config = readArdoProjectState(viteConfig.plugins)?.resolvedConfig
  if (config == null) throw new Error("No Ardo project found.")
  const { current } = snapshotVersionFolders(config)
  const client = path.resolve(viteConfig.root, viteConfig.environments.client.build.outDir)
  const server = path.resolve(viteConfig.root, viteConfig.environments.ssr.build.outDir)
  const snapshots = await assertSeparateSnapshotDirectory(
    path.resolve(root, parsed.snapshots ?? defaultSnapshotsDir),
    [client, server, ...(viteConfig.publicDir === "" ? [] : [viteConfig.publicDir])]
  )
  const archive = await captureVersionSnapshot({
    id: parsed.id,
    snapshots,
    client,
    server,
    version: current,
    deploymentBase: config.deploymentBase,
  })
  return path.relative(root, archive)
}
