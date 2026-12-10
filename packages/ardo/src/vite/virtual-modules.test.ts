import { expect, it } from "vitest"

import { resolveConfig } from "../config"
import { loadVirtualModule, RESOLVED_IDS, VIRTUAL_MODULE_ID } from "./virtual-modules"

async function loadClientMarkdown(markdown?: { toc: { level: [number, number] } }) {
  const resolvedConfig = resolveConfig(
    { title: "Docs", buildHash: "", ...(markdown === undefined ? {} : { markdown }) },
    "/project"
  )
  const code = await loadVirtualModule(RESOLVED_IDS[VIRTUAL_MODULE_ID]!, {
    routesDir: "/project/app/routes",
    resolvedConfig,
  })
  const clientConfig: { markdown?: unknown } = JSON.parse(code!.slice("export default ".length))
  return clientConfig.markdown
}

it("passes the outline heading levels to the client config for DOM outlines", async () => {
  const custom = await loadClientMarkdown({ toc: { level: [2, 4] } })
  expect(custom).toStrictEqual({ toc: { level: [2, 4] } })
  const defaults = await loadClientMarkdown()
  expect(defaults).toStrictEqual({ toc: { level: [2, 3] } })
})
