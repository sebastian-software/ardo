import { stripVTControlCharacters } from "node:util"
import { createLogger, type InlineConfig, type Logger } from "vite"

/**
 * Vite names a failing config by the file it loaded, which is Ardo's generated
 * wrapper under `node_modules/.ardo`. Ardo reports the failure itself with the
 * real cause, so that line is dropped.
 */
export function createProjectConfigLogger(
  wrapperPath: string,
  options: Pick<InlineConfig, "clearScreen" | "logLevel"> = {},
  { quietBuild = false }: { quietBuild?: boolean } = {}
): Logger {
  const logger = createLogger(options.logLevel, { allowClearScreen: options.clearScreen })
  if (quietBuild) {
    const logInfo = logger.info.bind(logger)
    logger.info = (message, infoOptions) => {
      // Vite announces each environment build outside its native bundle reporter.
      if (infoOptions?.environment && isViteBuildProgress(stripVTControlCharacters(message))) return
      logInfo(message, infoOptions)
    }
  }
  const logError = logger.error.bind(logger)
  logger.error = (message, errorOptions) => {
    if (
      typeof message === "string" &&
      message.includes(`failed to load config from ${wrapperPath}`)
    )
      return
    logError(message, errorOptions)
  }
  return logger
}

function isViteBuildProgress(message: string): boolean {
  return /^(?:vite v\S+ building |✓ built in )/u.test(message)
}
