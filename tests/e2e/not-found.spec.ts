import { expect, test } from "@playwright/test"

test("the deployment fallback has a not-found title in its server HTML", async ({ request }) => {
  const response = await request.get("/404.html")
  expect(response.ok()).toBe(true)
  expect(await response.text()).toContain("<title>Page not found | Ardo</title>")
})

for (const [locale, heading, title, home] of [
  ["de", "Diese Seite hat sich verirrt", "Seite nicht gefunden", "Zur Startseite"],
  ["es", "Esta página se ha perdido", "Página no encontrada", "Volver al inicio"],
  ["fr", "Cette page s’est égarée", "Page introuvable", "Retour à l’accueil"],
]) {
  test(`the deployment fallback uses the requested ${locale} locale without a redirect`, async ({
    page,
    request,
  }) => {
    const errors: string[] = []
    page.on("pageerror", (error) => errors.push(error.message))
    const path = `/v6/${locale}/x/`
    const fallback = await request.get("/404.html")
    const response = (await page.goto(path))!
    expect(response.status()).toBe(404)
    expect(await response.text()).toBe(await fallback.text())

    await expect(page.getByRole("heading", { name: heading })).toBeVisible()
    await expect(page.getByRole("link", { name: home })).toHaveAttribute("href", `/${locale}/`)
    await expect(page.locator("html")).toHaveAttribute("lang", locale)
    await expect(page).toHaveTitle(`${title} | Ardo`)
    expect(new URL(page.url()).pathname).toBe(path)
    expect(errors).toEqual([])
  })
}
