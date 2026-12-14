import { defineArdoConfig } from "ardo/config"

export default defineArdoConfig({
  title: "Ardo Basic Example",
  description: "A simple documentation site built with Ardo",
  // Set siteUrl to the public origin when deploying your copy of this site.
  // siteUrl: "https://docs.example.com",
  // Page URLs end with a slash (/guide/), as most static hosts serve them.
  trailingSlash: true,
})
