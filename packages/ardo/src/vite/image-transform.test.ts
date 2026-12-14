import { expect, it } from "vitest"
import { transformImageImports } from "./image-transform"

function transform(body: string) {
  return transformImageImports(
    `
    import { ArdoImage as Photo } from "ardo/ui"
    import hero from "./hero.jpg"
    ${body}
  `,
    "page.tsx"
  )?.code
}

it("shares one prepared import and keeps the URL available for other consumers", () => {
  const code = transform(`
    const __ardoImage0 = "🍎"
    export const view = <a href={hero}>
      <Photo src={hero} sizes="33vw" />
      <Photo {...props} src={hero} />
      <img src={hero} />
    </a>
  `)
  expect(code).toContain("<a href={hero}>")
  expect(code).toContain("<img src={hero} />")
  expect(code).toContain('<Photo image={__ardoImage0_} sizes="33vw" />')
  expect(code).toContain("<Photo {...props} image={__ardoImage0_} />")
  expect(code?.match(/hero\.jpg\?ardo-image/gu)).toHaveLength(1)
})

it("resolves imported names independently of declarations in other scopes", () => {
  const code = transform(`
    const fromProps = ({hero}: Props) => <Photo src={hero}/>
    function local() { const hero = "local"; return <Photo src={hero}/> }
    function other(Photo: Component) { return <Photo src={hero}/> }
    export const view = <Photo src={hero}/>
  `)
  expect(code?.match(/<Photo src=\{hero\}/gu)).toHaveLength(3)
  expect(code).toContain("export const view = <Photo image={__ardoImage0}")
})

it("leaves runtime URLs, explicit images and unrelated components alone", () => {
  expect(
    transform(`
    import raw from "./hero.jpg?url"
    import { ArdoImage } from "other"
    const view = <>
      <Photo src={raw} />
      <Photo src={hero} {...props} />
      <Photo src={hero} image={prepared} />
      <Photo src="./hero.jpg" />
      <Photo src={show ? hero : other} />
      <ArdoImage src={hero} />
    </>
  `)
  ).toBeUndefined()
})
