import { mkdtemp, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { UpdateError } from "@sebastian-software/app-tracking"
import { afterEach, describe, expect, it, vi } from "vitest"

import { isCliEntrypoint, runCli } from "./run"
import type { CliServices } from "./services"
import { createProjectConfigLogger } from "./project-logger"
import { parseViteArguments, ViteUsageError } from "./vite-command"

function serviceFixture() {
  const status = { reporting: { decision: "declined", collectOptIn: false } }
  const services: CliServices = {
    recordInvocation: vi.fn().mockResolvedValue({ ok: true, value: "suppressed" }),
    complete: vi.fn().mockResolvedValue({ reporting: { ok: true, value: false } }),
    checkForUpdates: vi.fn().mockResolvedValue({
      ok: true,
      value: {
        latestVersion: "6.1.0",
        stale: false,
        releaseUrl: "https://github.com/sebastian-software/ardo/releases/tag/ardo-v6.1.0",
      },
    }),
    status: vi.fn().mockResolvedValue(status),
    preview: vi.fn().mockResolvedValue({ open: [], batches: [] }),
    enableReporting: vi.fn().mockResolvedValue(status),
    withdrawReporting: vi.fn().mockResolvedValue(status),
    deleteReporting: vi.fn().mockResolvedValue({ deletion: "pending", handedOff: false, status }),
  }
  const output: string[] = []
  const stream = {
    isTTY: false,
    write(value: string | Uint8Array) {
      output.push(String(value))
      return true
    },
  }
  return { services, output, stream, options: { services, stdout: stream, stderr: stream } }
}

afterEach(() => vi.unstubAllEnvs())

describe("Ardo CLI", () => {
  it("keeps help, version, invalid commands, and settings help free of reporting", async () => {
    const { services, options } = serviceFixture()
    for (const args of [
      ["--help"],
      ["--version"],
      ["unknown"],
      ["build", "--help"],
      ["telemetry", "--help"],
      ["update-check", "--help"],
    ]) {
      await runCli(args, { ...options, runVite: async () => ({ code: 0 }) })
    }
    expect(services.recordInvocation).not.toHaveBeenCalled()
    expect(services.status).not.toHaveBeenCalled()
    expect(services.checkForUpdates).not.toHaveBeenCalled()
    expect(services.complete).not.toHaveBeenCalled()
  })

  it.each([
    [["buld"], 'Unknown command "buld". Did you mean "build"?'],
    [
      ["build", "--prot", "3000"],
      'Unknown option --prot. Did you mean --port? Use --port with "ardo dev".',
    ],
    [["build", "--port", "3000"], 'Unknown option --port. Use --port with "ardo dev".'],
    [["preview", "--prot=3000"], "Unknown option --prot. Did you mean --port?"],
    [["lint", "--formt", "json"], "Unknown option --formt. Did you mean --format?"],
    [
      ["version", "snapshot", "v6", "--snaphots", "dir"],
      "Unknown option --snaphots. Did you mean --snapshots?",
    ],
  ] as const)("explains an unknown command or option (%j)", async (args, message) => {
    const { options, output } = serviceFixture()
    expect(await runCli(args, options)).toStrictEqual({ type: "exit", code: 2 })
    expect(output.join("")).toContain(message)
    expect(output.join("")).not.toContain("Usage: ardo")
    expect(output.join("")).not.toContain("failed:")
  })

  it.each(["init", "create"])("directs %s to the agent setup instructions", async (command) => {
    const { options, output } = serviceFixture()
    expect(await runCli([command], options)).toStrictEqual({ type: "exit", code: 2 })
    expect(output.join("")).toContain("https://ardo-docs.dev/agent.md")
  })

  it("requires explicit informed consent before enabling reporting", async () => {
    const { services, options, output } = serviceFixture()
    expect(await runCli(["telemetry", "enable"], options)).toStrictEqual({ type: "exit", code: 2 })
    expect(services.enableReporting).not.toHaveBeenCalled()
    expect(output.join("")).toContain("Reporting is optional")
    expect(await runCli(["telemetry", "enable", "--yes"], options)).toStrictEqual({
      type: "exit",
      code: 0,
    })
    expect(services.enableReporting).toHaveBeenCalledWith({ consent: "informed" })
    expect(services.recordInvocation).not.toHaveBeenCalled()
  })

  it.each([
    ["status", "status"],
    ["preview", "preview"],
    ["disable", "withdrawReporting"],
    ["delete", "deleteReporting"],
  ] as const)("routes telemetry %s to the SDK's %s operation", async (action, operation) => {
    const { services, options } = serviceFixture()
    expect(await runCli(["telemetry", action], options)).toStrictEqual({ type: "exit", code: 0 })
    expect(services[operation]).toHaveBeenCalledOnce()
    expect(services.recordInvocation).not.toHaveBeenCalled()
  })

  it("reports settings failures without changing build exit codes", async () => {
    const { services, options } = serviceFixture()
    vi.mocked(services.status).mockRejectedValue(new Error("unavailable"))
    expect(await runCli(["telemetry", "status"], options)).toStrictEqual({ type: "exit", code: 1 })
    expect(
      await runCli(["build"], { ...options, runVite: async () => ({ code: 7 }) })
    ).toStrictEqual({ type: "exit", code: 7 })
    expect(services.complete).toHaveBeenCalledOnce()
    vi.mocked(services.recordInvocation).mockRejectedValue(new Error("unavailable"))
    expect(
      await runCli(["build"], { ...options, runVite: async () => ({ code: 0 }) })
    ).toStrictEqual({ type: "exit", code: 0 })
    expect(services.complete).toHaveBeenCalledTimes(2)
  })

  it("completes SDK handoff before entering a long-lived server, including a failing command", async () => {
    const { services, options } = serviceFixture()
    const runVite = vi.fn(async () => {
      expect(services.complete).toHaveBeenCalledOnce()
      throw new Error("failed")
    })
    expect(await runCli(["dev"], { ...options, runVite })).toStrictEqual({ type: "exit", code: 1 })
    expect(services.recordInvocation).toHaveBeenCalledWith("dev")
  })

  it("checks updates independently of usage reporting", async () => {
    const { services, options, output } = serviceFixture()
    expect(await runCli(["update-check"], options)).toStrictEqual({ type: "exit", code: 0 })
    expect(JSON.parse(output.join("")).latestVersion).toBe("6.1.0")
    expect(services.recordInvocation).not.toHaveBeenCalled()
    expect(services.status).not.toHaveBeenCalled()
    expect(services.complete).toHaveBeenCalledOnce()
  })

  it("prints null when the SDK offers no update, without claiming the install is current", async () => {
    const { services, options, output } = serviceFixture()
    vi.mocked(services.checkForUpdates).mockResolvedValue({ ok: true, value: undefined })
    expect(await runCli(["update-check"], options)).toStrictEqual({ type: "exit", code: 0 })
    expect(output.join("")).toBe("null\n")
    expect(services.complete).toHaveBeenCalledOnce()
  })

  it("reports an explicit update-check failure and completes SDK cleanup", async () => {
    const { services, options } = serviceFixture()
    vi.mocked(services.checkForUpdates).mockResolvedValue({
      ok: false,
      error: new UpdateError("Network"),
    })
    expect(await runCli(["update-check"], options)).toStrictEqual({ type: "exit", code: 1 })
    expect(services.complete).toHaveBeenCalledOnce()
  })

  it("renders SDK update notices only on eligible terminal output", async () => {
    vi.stubEnv("CI", undefined)
    vi.stubEnv("CONTINUOUS_INTEGRATION", undefined)
    const { services, options, stream, output } = serviceFixture()
    stream.isTTY = true
    await runCli(["build"], { ...options, runVite: async () => ({ code: 0 }) })
    expect(services.checkForUpdates).toHaveBeenCalledOnce()
    expect(output.join("")).toContain("Ardo 6.1.0 is available")
  })

  it.each([["--logLevel", "silent"], ["--logLevel=silent"], ["-l", "silent"]])(
    "suppresses update notices in silent mode: %j",
    async (...flags) => {
      vi.stubEnv("CI", undefined)
      vi.stubEnv("CONTINUOUS_INTEGRATION", undefined)
      const { services, options, stream } = serviceFixture()
      stream.isTTY = true
      await runCli(["build", ...flags], { ...options, runVite: async () => ({ code: 0 }) })
      expect(services.recordInvocation).toHaveBeenCalledWith("build")
      expect(services.checkForUpdates).not.toHaveBeenCalled()
    }
  )

  it("drops Vite's wrapper-path line when the project config fails to load", () => {
    const wrapper = "/project/node_modules/.ardo/vite-abc123.config.mjs"
    const errors: string[] = []
    const originalError = console.error
    console.error = (...args: unknown[]) => {
      errors.push(args.map(String).join(" "))
    }
    try {
      const logger = createProjectConfigLogger(wrapper)
      logger.error(`failed to load config from ${wrapper}`)
      logger.error('[ardo] Unknown configuration option "Brand".')
    } finally {
      console.error = originalError
    }

    expect(errors).toHaveLength(1)
    expect(errors[0]).toContain("Unknown configuration option")
  })

  it("preserves Vite logging of Error objects from filesystem watcher failures", () => {
    const output = vi.spyOn(console, "error").mockImplementation(vi.fn())
    const failure = new Error("filesystem watcher failed")
    try {
      const logger = createProjectConfigLogger("/project/node_modules/.ardo/vite.config.mjs", {
        clearScreen: false,
      })
      // Vite passes watcher failures directly despite Logger.error's string type.
      expect(() => Reflect.apply(logger.error, logger, [failure, { error: failure }])).not.toThrow()
      expect(output).toHaveBeenCalledWith(failure)
      expect(logger.hasErrorLogged(failure)).toBe(true)
    } finally {
      output.mockRestore()
    }
  })

  it("prints help and version without resolving a framework command", async () => {
    let help = ""
    let version = ""

    const helpOutcome = await runCli(["--help"], {
      stdout: {
        write(value) {
          help += typeof value === "string" ? value : Buffer.from(value).toString()
          return true
        },
      },
    })
    const versionOutcome = await runCli(["--version"], {
      stdout: {
        write(value) {
          version += typeof value === "string" ? value : Buffer.from(value).toString()
          return true
        },
      },
    })

    expect(helpOutcome).toStrictEqual({ type: "exit", code: 0 })
    expect(help).toContain("Usage: ardo <command>")
    expect(versionOutcome).toStrictEqual({ type: "exit", code: 0 })
    expect(version.trim()).toMatch(/^\d+\.\d+\.\d+/u)
  })

  it("lists agent recipes without usage reporting or Vite", async () => {
    const { services, options, output } = serviceFixture()
    const runVite = vi.fn(async () => ({ code: 0 }))
    expect(await runCli(["add"], { ...options, runVite })).toStrictEqual({ type: "exit", code: 0 })
    expect(output.join("")).toContain("Available recipes:")
    expect(runVite).not.toHaveBeenCalled()
    expect(services.recordInvocation).not.toHaveBeenCalled()
    expect(services.complete).not.toHaveBeenCalled()
  })

  it("hands build and dev to Vite with the parsed root and options", async () => {
    const calls: Array<{ command: string; args: readonly string[]; cwd: string }> = []
    const outcome = await runCli(["build", "docs", "--mode", "staging"], {
      cwd: "/work",
      async runVite(command, args, options) {
        calls.push({ command, args, cwd: options.cwd })
        return { code: 0 }
      },
    })

    expect(outcome).toStrictEqual({ type: "exit", code: 0 })
    expect(calls).toStrictEqual([
      { command: "build", args: ["docs", "--mode", "staging"], cwd: "/work" },
    ])
  })

  it("reports a failed build and a usage error with distinct exit codes", async () => {
    let stderr = ""
    const streams = {
      stderr: {
        write(value: string | Uint8Array) {
          stderr += typeof value === "string" ? value : Buffer.from(value).toString()
          return true
        },
      },
    }
    const failed = await runCli(["build"], {
      ...streams,
      async runVite() {
        throw new Error("render failed")
      },
    })
    const usage = await runCli(["dev", "--port", "nope"], streams)

    expect(failed).toStrictEqual({ type: "exit", code: 1 })
    expect(usage).toStrictEqual({ type: "exit", code: 2 })
    expect(stderr).toContain("Ardo build failed: render failed")
    expect(stderr).toContain("Ardo dev failed: Invalid port: nope")
  })

  it("parses dev and build options into Vite's inline config", () => {
    expect(
      parseViteArguments(
        "dev",
        ["site", "--host", "--port", "3000", "--open", "/guide", "--force"],
        "/work"
      )
    ).toStrictEqual({
      root: path.resolve("/work", "site"),
      config: undefined,
      help: false,
      inline: {
        optimizeDeps: { force: true },
        server: { host: true, port: 3000, open: "/guide" },
      },
    })
    expect(
      parseViteArguments("build", ["-c", "vite.custom.ts", "--no-minify", "-l", "warn"], "/work")
    ).toStrictEqual({
      root: path.resolve("/work"),
      config: "vite.custom.ts",
      help: false,
      inline: { logLevel: "warn", build: { minify: false } },
    })
    expect(() => parseViteArguments("build", ["--port", "1"], "/work")).toThrow(ViteUsageError)
    expect(() => parseViteArguments("build", ["a", "b"], "/work")).toThrow(
      "at most one project root"
    )
  })

  it("recognizes the executable even when invoked through a symlink", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "ardo-cli-entry-"))
    const target = path.join(root, "cli.js")
    const link = path.join(root, "ardo")

    try {
      await writeFile(target, "")
      await symlink(target, link)

      expect(isCliEntrypoint(pathToFileURL(target).href, link)).toBe(true)
      expect(isCliEntrypoint(pathToFileURL(target).href, undefined)).toBe(false)
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })
})
