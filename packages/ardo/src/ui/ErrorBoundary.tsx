import { use, useEffect } from "react"

import { useArdoLabels } from "../runtime/hooks"
import { useArdoHomePath } from "../runtime/locale"
import { ArdoNotFoundDocumentContext, DEFAULT_NOT_FOUND_TITLE } from "../runtime/not-found-context"
import { ArdoLink } from "../runtime/page"
import { type ArdoPageError, isArdoNotFound, useArdoPage } from "../runtime/page-context"

import * as styles from "./ErrorBoundary.css"
import { ArdoOwlMark } from "./OwlMark"

export type ArdoErrorBoundaryProps = {
  /** Override the 404 copy. Defaults come from `labels.errorPage` and the locale's home page. */
  notFound?: {
    title?: string
    description?: string
    homeLabel?: string
    homeHref?: string
  }
  /** Override the copy for other errors. Defaults come from `labels.errorPage`. */
  error?: {
    title?: string
    description?: string
    homeLabel?: string
    homeHref?: string
  }
}

/**
 * Themed error/404 page. Ardo renders it for missing pages and explicit error pages;
 * export a different `ErrorBoundary` from `app/root.tsx` to replace it.
 *
 * @example
 * ```tsx
 * // app/root.tsx
 * export { ArdoErrorBoundary as ErrorBoundary } from "ardo/ui"
 * ```
 */
export function ArdoErrorBoundary(props: ArdoErrorBoundaryProps = {}) {
  const { error } = useArdoPage()
  const status = isStatusError(error) ? error.status : undefined
  const is404 = isArdoNotFound(error)
  // A missing page renders inside the site's root, which provides the main
  // landmark. A render error replaces the root, so this page brings its own.
  const Container = is404 ? "div" : "main"

  const labels = useArdoLabels().errorPage
  const homeHref = useArdoHomePath()
  const copy = is404
    ? {
        title: labels.notFoundTitle,
        description: labels.notFoundDescription,
        homeLabel: labels.home,
        homeHref,
        ...props.notFound,
      }
    : {
        title: labels.errorTitle,
        description: labels.errorDescription,
        homeLabel: labels.home,
        homeHref,
        ...props.error,
      }

  const notFoundDocument = use(ArdoNotFoundDocumentContext)
  const documentTitle = labels.notFoundDocumentTitle ?? DEFAULT_NOT_FOUND_TITLE
  if (is404) notFoundDocument?.recordTitle?.(documentTitle)
  useEffect(() => {
    if (is404) notFoundDocument?.updateTitle?.(documentTitle)
  }, [is404, notFoundDocument, documentTitle])

  const statusLabel = labels.status(status)
  const errorDetails = is404 ? undefined : formatErrorDetails(error)

  return (
    <Container className={is404 ? `${styles.root} ${styles.inRoot}` : styles.root}>
      <section className={styles.card}>
        <ArdoOwlMark size={120} className={styles.owl} />
        <p className={styles.status}>{statusLabel}</p>
        <h1 className={styles.title}>{copy.title}</h1>
        <p className={styles.description}>{copy.description}</p>
        <div className={styles.actions}>
          <ArdoLink to={copy.homeHref} className={styles.primaryAction}>
            {copy.homeLabel}
          </ArdoLink>
          {!is404 && (
            <button
              type="button"
              onClick={() => {
                globalThis.location.reload()
              }}
              className={styles.secondaryAction}
            >
              {labels.reload}
            </button>
          )}
        </div>
        {errorDetails != null && (
          <details className={styles.details}>
            <summary className={styles.detailsSummary}>{labels.details}</summary>
            <pre className={styles.detailsPre}>{errorDetails}</pre>
          </details>
        )}
      </section>
    </Container>
  )
}

function isStatusError(error: ArdoPageError | undefined): error is { status: number } {
  return error != null && !(error instanceof Error)
}

function formatErrorDetails(error: ArdoPageError | undefined): string | undefined {
  if (isStatusError(error)) {
    return error.message != null && error.message.length > 0 ? error.message : undefined
  }
  if (error instanceof Error) {
    return error.stack ?? error.message
  }
  return undefined
}
