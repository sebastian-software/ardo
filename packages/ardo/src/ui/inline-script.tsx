/**
 * Ardo's own inline code, which React would escape as text children. Hydration keeps the server's
 * copy, so a client build may pass an empty string instead of shipping code that already ran.
 */
export function InlineScript({ code }: { code: string }) {
  return <script dangerouslySetInnerHTML={{ __html: code }} suppressHydrationWarning />
}
