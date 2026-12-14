import { getCollection } from "virtual:ardo/collections"

function checkInvalidCollection() {
  // @ts-expect-error The registered collection names must be spelled correctly.
  getCollection("recpes")
}
void checkInvalidCollection

export default function CatalogPage() {
  const recipes = getCollection("recipes")

  return (
    <main>
      <h1>Recipe catalog</h1>
      <p>
        This page reads the same static collection that supplies the generated documentation routes.
      </p>
      <ul>
        {recipes.map((recipe) => (
          <li key={recipe.sourcePath}>
            <strong>{recipe.data.title}</strong>: {recipe.data.summary}
          </li>
        ))}
      </ul>
    </main>
  )
}
