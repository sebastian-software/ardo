import { parseArgs, type ParseArgsConfig } from "node:util"

import { suggestOptionName } from "../config/option-keys"

export class CliUsageError extends Error {}

export class UnknownOptionError extends CliUsageError {}

type RelatedCommand = { command: string; names: string[] }

export function unknownOption(option: string, names: string[], related?: RelatedCommand) {
  const name = option.replace(/^--?(?:no-)?/u, "")
  const alternatives = related?.names ?? []
  const suggestion =
    names.includes(name) || alternatives.includes(name)
      ? undefined
      : (suggestOptionName(name, names) ?? suggestOptionName(name, alternatives))
  const prefix = option.startsWith("--no-") ? "--no-" : "--"
  const target = suggestion ?? name
  let message = `Unknown option ${option}.`
  if (suggestion != null) message += ` Did you mean ${prefix}${suggestion}?`
  if (related && !names.includes(target) && alternatives.includes(target)) {
    message += ` Use --${target} with "ardo ${related.command}".`
  }
  return new UnknownOptionError(message)
}

/** Keep Node's argument semantics and format unknown flags from its parsed option tokens. */
export function parseCliArgs<const Config extends ParseArgsConfig>(
  config: Config,
  related?: RelatedCommand
) {
  try {
    return parseArgs<Config>(config)
  } catch (error) {
    if (
      error instanceof Error &&
      "code" in error &&
      error.code === "ERR_PARSE_ARGS_UNKNOWN_OPTION"
    ) {
      const options = config.options ?? {}
      const { tokens } = parseArgs({ ...config, strict: false, tokens: true } as const)
      const unknown = tokens?.find(
        (token) =>
          token.kind === "option" &&
          (!Object.hasOwn(options, token.name) ||
            (token.rawName === `--no-${token.name}` && options[token.name]?.type !== "boolean"))
      )
      if (unknown?.kind === "option")
        throw unknownOption(unknown.rawName, Object.keys(options), related)
    }
    throw new CliUsageError(error instanceof Error ? error.message : String(error), {
      cause: error,
    })
  }
}

export function helpColumns(rows: Array<[label: string, description: string]>): string {
  const width = Math.max(...rows.map(([label]) => label.length)) + 2
  return rows.map(([label, description]) => `  ${label.padEnd(width)}${description}`).join("\n")
}
