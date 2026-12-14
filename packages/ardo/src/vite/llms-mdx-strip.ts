import type { MarkdownConfig } from "../config/types"
import { prepareNativeMarkdown } from "../markdown/native-metadata"
import { projectMdxComponent } from "./llms-mdx-components"
import { projectMdxElements } from "./llms-mdx-elements"

/** Preserve authored Markdown and code while projecting static MDX content. */
export function stripMdxSyntaxOutsideCodeFences(
  content: string,
  title?: string,
  options: { format?: "md" | "mdx"; markdown?: MarkdownConfig } = {}
): string {
  const format = options.format ?? "mdx"
  const { prepared } = prepareNativeMarkdown(content, format, options.markdown ?? {})
  const projection = prepared.projectMarkdown({ frontMatter: "omit", omitTitleHeading: title })
  return format === "mdx"
    ? projectMdxElements(content, projection.diagnostics, projectMdxComponent)
    : projection.markdown
}
