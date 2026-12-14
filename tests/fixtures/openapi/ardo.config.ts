import { defineArdoConfig } from "ardo/config"

export default defineArdoConfig({
  title: "OpenAPI example",
  siteUrl: "https://pets.example",
  trailingSlash: true,
  openapi: { spec: "openapi.yaml" },
})
