import { ArdoHero } from "ardo/ui"

export default function HomePage() {
  return (
    <ArdoHero
      name="RTL fixture"
      tagline="An English and an Arabic route tree."
      actions={[{ text: "Introduction", link: "/en/guide/introduction", theme: "brand" }]}
    />
  )
}
