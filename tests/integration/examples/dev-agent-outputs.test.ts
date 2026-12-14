import { execFileSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { expect, it } from "vitest"

import { assertDevSSR } from "./dev-server"
import { createTestProject } from "./project"

it.each([
  { base: "/", directories: undefined },
  { base: "/docs/", directories: ["guide"] },
])("serves current agent exports at $base with the static build's bytes", async (options) => {
  const { base } = options
  const root = createTestProject()
  try {
    const routes = path.join(root, "app/routes")
    const client = path.join(root, "build/client")
    const cli = path.join(root, "node_modules/.bin/ardo")
    const exportedFiles = [
      "robots.txt",
      "llms.txt",
      "llms-full.txt",
      "v6/llms.txt",
      "v6/de/llms.txt",
      "v6/de/guide/llms-full.txt",
      "v6/de/guide/start.md",
    ]
    if (base === "/") {
      exportedFiles.push(
        ".well-known/agent-skills/index.json",
        ".well-known/agent-skills/guide/SKILL.md",
        ".well-known/ard.json",
        ".well-known/ai-catalog.json"
      )
    }

    fs.writeFileSync(
      path.join(root, "ardo.config.ts"),
      `export default {
  title: "Agent docs",
  siteUrl: "https://docs.example.com",
  base: ${JSON.stringify(base)},
  trailingSlash: true,
  i18n: { defaultLocale: "en", locales: [{ id: "en" }, { id: "de" }] },
  versioning: ${JSON.stringify({ current: "v6", versions: [{ id: "v6", path: "/v6/" }], directories: options.directories })},
  seo: { llms: { sections: ["guide"] } },
}`
    )
    fs.rmSync(routes, { recursive: true })
    for (const locale of ["en", "de"]) {
      fs.mkdirSync(path.join(routes, locale, "guide"), { recursive: true })
      fs.writeFileSync(path.join(routes, locale, "index.md"), "# Agent docs\n")
      fs.writeFileSync(
        path.join(routes, locale, "guide/start.mdx"),
        "---\ntitle: The guide\n---\n\nOriginal text.\n"
      )
      fs.writeFileSync(
        path.join(routes, locale, "hidden.md"),
        "---\nllms: false\n---\n\n# Hidden from exports\n"
      )
    }
    const skill = path.join(root, "skills/guide")
    fs.mkdirSync(skill, { recursive: true })
    fs.writeFileSync(
      path.join(skill, "SKILL.md"),
      "---\nname: guide\ndescription: Help readers start.\n---\n\n# Guide skill\n"
    )
    execFileSync(process.execPath, [cli, "build", "--logLevel", "error"], { cwd: root })

    const page = `${base}v6/de/guide/start`
    await assertDevSSR(root, {
      pathname: `${page}/`,
      contains: "Original text.",
      async afterFirstResponse({ origin, html }) {
        expect(html.includes(`href="${page}.md"`), "page action links to the Markdown export").toBe(
          true
        )
        expect(html).toContain("View as Markdown")
        expect(html).toContain("Copy page")
        for (const file of exportedFiles) {
          const response = await fetch(`${origin}${base}${file}`, { redirect: "manual" })
          expect(response.status, file).toBe(200)
          expect(await response.text(), file).toBe(fs.readFileSync(path.join(client, file), "utf8"))
        }

        const head = await fetch(`${origin}${page}.md`, { method: "HEAD" })
        expect(head.status).toBe(200)
        expect(head.headers.get("content-type")).toMatch(/^text\/markdown/u)
        expect(await head.text()).toBe("")

        fs.writeFileSync(
          path.join(routes, "de/guide/start.mdx"),
          "---\ntitle: The guide\n---\n\nEdited text.\n"
        )
        const editedPage = await fetch(`${origin}${page}.md`)
        expect(await editedPage.text()).toContain("Edited text.")
        const editedExport = await fetch(`${origin}${base}v6/de/llms-full.txt`)
        expect(await editedExport.text()).toContain("Edited text.")

        fs.rmSync(path.join(routes, "de/guide/start.mdx"))
        const missing = await fetch(`${origin}${page}.md`)
        expect(missing.status).toBe(404)
        const hidden = options.directories ? `${base}de/hidden.md` : `${base}v6/de/hidden.md`
        const excluded = await fetch(`${origin}${hidden}`)
        expect(excluded.status).toBe(404)
      },
    })
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
