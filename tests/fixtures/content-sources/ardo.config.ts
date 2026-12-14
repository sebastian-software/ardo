import { defineArdoConfig, defineCollection } from "ardo/config"

export const collections = {
  recipes: defineCollection({
    from: "project-content/recipes",
    schema: (data) => ({ summary: String(data.summary), title: String(data.title) }),
    to: "recipes",
  }),
}

export default defineArdoConfig({
  title: "Ardo Content Sources Fixture",
  collections,
})
