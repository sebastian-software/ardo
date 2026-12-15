import { inspect } from "node:util"

import { lintRuleIds } from "../config/lint-rules"

/** Frontmatter keys Ardo reads; other keys are reported as unknown. */
export const knownFrontmatterFields = new Set([
  "id",
  "path",
  "publishedAt",
  "updatedAt",
  "tags",
  "authors",
  "coverImage",
  "draft",
  "fullWidth",
  "contentWidth",
  "images",
  "feedContent",
  "_ardoPost",
  "_ardoApi",
  "banner",
  "canonical",
  "collapsed",
  "description",
  "editLink",
  "features",
  "hero",
  "lastUpdated",
  "layout",
  "lede",
  "lint",
  "llms",
  "next",
  "ogDescription",
  "ogImage",
  "ogTitle",
  "ogType",
  "order",
  "outline",
  "pageActions",
  "prev",
  "redirectFrom",
  "sidebar",
  "sitemap",
  "sourceFile",
  "title",
  "twitterCard",
  "twitterDescription",
  "twitterImage",
  "twitterTitle",
])

export const stringFrontmatterFields = new Set([
  "id",
  "path",
  "publishedAt",
  "updatedAt",
  "feedContent",
  "canonical",
  "description",
  "ogDescription",
  "ogImage",
  "ogTitle",
  "ogType",
  "sourceFile",
  "title",
  "twitterDescription",
  "twitterImage",
  "twitterTitle",
])

export const booleanFrontmatterFields = new Set([
  "draft",
  "fullWidth",
  "collapsed",
  "editLink",
  "lastUpdated",
  "lede",
  "llms",
  "pageActions",
  "sitemap",
])

const paginationExpectation =
  'false, a string, or an object with "text" and exactly one of "to" or "href"'
const structuredFrontmatterExpectations: Record<string, string> = {
  _ardoPost: "an object",
  _ardoApi: 'an object with a string "section" and an optional string "category"',
  authors: "an array of strings",
  banner: 'a non-empty string or an object with a non-empty "content" string',
  contentWidth: '"reading" or "page"',
  coverImage: "an object",
  features: 'an array of objects with string "title" and "details" keys',
  hero: "an object with optional name, text, tagline, image, and actions",
  images: "an object",
  layout: '"bare" or "default"',
  lint: `a boolean or an object with a "disable" array of rule names (${lintRuleIds.join(", ")})`,
  next: paginationExpectation,
  order: "a number",
  outline: "a boolean, a heading level from 1 to 6, or an ascending [min, max] range of levels",
  prev: paginationExpectation,
  redirectFrom: 'an absolute site path such as "/old-page/" or an array of site paths',
  sidebar: 'a boolean, "leaf", or an object with a text label or badge',
  tags: "an array of strings",
  twitterCard: '"summary" or "summary_large_image"',
}

export function expectedFrontmatterValue(field: string): string {
  if (stringFrontmatterFields.has(field)) return "a string"
  if (booleanFrontmatterFields.has(field)) return "a boolean"
  return structuredFrontmatterExpectations[field]
}

export function describeFrontmatterValue(value: unknown): string {
  if (typeof value === "string" && value.length <= 60) return JSON.stringify(value)
  return inspect(value, {
    breakLength: Infinity,
    customInspect: false,
    depth: 1,
    maxArrayLength: 6,
    maxStringLength: 60,
  })
}
