import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

import { getDiagnosticHelp } from "./diagnostics"
import { getPreviewHelp } from "./preview"
import { runCli } from "./run"
import { getViteCommandHelp } from "./vite-command"

const gettingStarted = path.resolve(
  import.meta.dirname,
  "../../../../docs/app/content/guide/getting-started.mdx"
)

const optionHelp = {
  dev: getViteCommandHelp("dev"),
  build: getViteCommandHelp("build"),
  preview: getPreviewHelp(),
  check: getDiagnosticHelp("check"),
  lint: getDiagnosticHelp("lint"),
}

type OptionCommand = keyof typeof optionHelp

/** The `## CLI Reference` section of Getting Started, up to the next H2. */
function cliReference(): string {
  const source = readFileSync(gettingStarted, "utf8")
  const start = source.indexOf("\n## CLI Reference\n")
  const end = source.indexOf("\n## ", start + 1)
  return source.slice(start, end === -1 ? undefined : end)
}

/** Long and short flags in a help text or a table cell, without `--help` and `-h`. */
function flags(text: string): string[] {
  const found = text.match(/(?<![\w-])--?[a-zA-Z][\w-]*/gu) ?? []
  return [...new Set(found)].filter((flag) => flag !== "--help" && flag !== "-h").sort()
}

/** The documented flags per command, read from the option table's first two columns. */
function documentedFlags(): Record<OptionCommand, string[]> {
  const result: Record<OptionCommand, Set<string>> = {
    dev: new Set(),
    build: new Set(),
    preview: new Set(),
    check: new Set(),
    lint: new Set(),
  }
  const rows = cliReference()
    .split("\n")
    .filter((line) => line.startsWith("| `-"))
  for (const row of rows) {
    const [options = "", commands = ""] = row.split("|").slice(1)
    for (const command of commands.match(/(?<=`)[a-z-]+(?=`)/gu) ?? []) {
      for (const flag of flags(options)) result[command as OptionCommand].add(flag)
    }
  }
  return Object.fromEntries(
    Object.entries(result).map(([command, set]) => [command, [...set].sort()])
  ) as Record<OptionCommand, string[]>
}

async function topLevelCommands(): Promise<string[]> {
  let help = ""
  await runCli(["--help"], {
    stdout: {
      write(value) {
        help += String(value)
        return true
      },
    },
  })
  const list = help.slice(help.indexOf("Commands:"), help.indexOf("Run "))
  return [...list.matchAll(/^ {2}([a-z-]+)/gmu)].map((match) => match[1] ?? "")
}

describe("CLI reference in Getting Started", () => {
  it.each(Object.keys(optionHelp) as OptionCommand[])(
    "documents exactly the options of ardo %s",
    (command) => {
      expect(flags(optionHelp[command])).toContain("--config")
      expect(documentedFlags()[command]).toStrictEqual(flags(optionHelp[command]))
    }
  )

  it("lists every command from ardo --help", async () => {
    const reference = cliReference()
    const commands = await topLevelCommands()
    expect(commands).toContain("update-check")
    const missing = commands.filter((command) => !reference.includes(`| \`ardo ${command}`))
    expect(missing).toStrictEqual([])
  })
})
