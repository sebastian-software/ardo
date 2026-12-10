import { ArdoHero } from "ardo/ui"

export default function HomePage() {
  return (
    <ArdoHero
      name="RTL fixture"
      tagline="شجرة مسارات إنجليزية وأخرى عربية."
      actions={[{ text: "مقدمة", link: "/ar/guide/introduction", theme: "brand" }]}
    />
  )
}
