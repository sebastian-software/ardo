// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { useMDXComponents } from "./provider"

afterEach(() => {
  cleanup()
})

function Links() {
  const { a: Link } = useMDXComponents()
  return (
    <>
      <Link href="https://example.com">external</Link>
      <Link href="http-api">relative http</Link>
    </>
  )
}

describe("MDX links", () => {
  it("opens only real URLs in a new tab", () => {
    render(<Links />)

    const external = screen.getByText("external")
    const relative = screen.getByText("relative http")

    expect(external.getAttribute("target")).toBe("_blank")
    expect(relative.getAttribute("href")).toBe("/http-api/")
    expect(relative.hasAttribute("target")).toBe(false)
  })
})

function Tasks() {
  const { li: ListItem } = useMDXComponents()
  return (
    <ul>
      <ListItem>
        <input type="checkbox" checked disabled /> <strong>Write</strong> <a href="/docs">docs</a>
        <ol>
          <ListItem>
            <input type="checkbox" checked={false} disabled /> Check links
          </ListItem>
        </ol>
      </ListItem>
      <ListItem>
        <input type="checkbox" checked disabled />
        <p>Publish documentation</p>
      </ListItem>
      <ListItem>Ordinary bullet</ListItem>
    </ul>
  )
}

it("gives Markdown task checkboxes the name of their own visible content", () => {
  render(<Tasks />)

  const write = screen.getByRole<HTMLInputElement>("checkbox", { name: "Write docs" })
  const checkLinks = screen.getByRole<HTMLInputElement>("checkbox", { name: "Check links" })
  const publish = screen.getByRole<HTMLInputElement>("checkbox", { name: "Publish documentation" })

  expect(write.checked).toBe(true)
  expect(write.disabled).toBe(true)
  expect(checkLinks.checked).toBe(false)
  expect(checkLinks.disabled).toBe(true)
  expect(publish.checked).toBe(true)
  expect(publish.disabled).toBe(true)
  expect(screen.getByRole("link", { name: "docs" }).getAttribute("href")).toBe("/docs")
  expect(screen.getByText("Ordinary bullet").tagName).toBe("LI")
})

function Headings() {
  const { h2: H2, h3: H3, h4: H4 } = useMDXComponents()
  return (
    <>
      <H2 id="start">
        Run <code>setup</code>
      </H2>
      <H3>Without an ID</H3>
      <H4 id="référence">More details</H4>
    </>
  )
}

it("names heading links without changing heading names or linking headings without an ID", () => {
  render(<Headings />)
  expect(screen.getByRole("heading", { name: "Run setup" }).id).toBe("start")
  expect(
    screen.getByRole("link", { name: "Link to section: Run setup" }).getAttribute("href")
  ).toBe("#start")
  expect(
    screen.getByRole("link", { name: "Link to section: More details" }).getAttribute("href")
  ).toBe("#r%C3%A9f%C3%A9rence")
  expect(screen.getAllByRole("link")).toHaveLength(2)
})
