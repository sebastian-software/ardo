import { defineArdoConfig } from "ardo/config"

export default defineArdoConfig({
  title: "OpenAPI example",
  trailingSlash: true,
  openapi: { spec: "openapi.yaml" },
})
