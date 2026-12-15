import { expect, it } from "vitest"

import * as config from "./config/public"
import * as root from "./index"
import * as runtime from "./runtime"

it("keeps the root type-only and exposes context through the runtime hook", () => {
  expect(Object.keys(root)).toStrictEqual([])
  expect(config).not.toHaveProperty("resolveConfig")
  expect(runtime).not.toHaveProperty("ArdoContext")
  expect(runtime).not.toHaveProperty("useIsActivePath")
  expect(runtime.useArdoActivePath).toBeTypeOf("function")
  expect(runtime.useArdoContext).toBeTypeOf("function")
})
