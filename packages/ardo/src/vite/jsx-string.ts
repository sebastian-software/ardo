export function decodeEscapedString(value: string): string {
  return value.replaceAll(
    /\\(u\{[\da-f]+\}|u[\da-f]{4}|x[\da-f]{2}|\r?\n|.)/gisu,
    (_match, character: string) => {
      if (character.startsWith("u{"))
        return String.fromCodePoint(Number.parseInt(character.slice(2, -1), 16))
      if (character.startsWith("u") || character.startsWith("x"))
        return String.fromCharCode(Number.parseInt(character.slice(1), 16))
      if (character === "n") return "\n"
      if (character === "r") return "\r"
      if (character === "t") return "\t"
      if (character === "b") return "\b"
      if (character === "f") return "\f"
      if (character === "v") return "\v"
      if (character === "0") return "\0"
      if (character === "\n" || character === "\r\n") return ""
      return character
    }
  )
}

export function readJsxStringLiteral(value: string | undefined): string | null {
  if (value == null) return null
  const match =
    /^(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|\{\s*"((?:[^"\\]|\\.)*)"\s*\}|\{\s*'((?:[^'\\]|\\.)*)'\s*\})$/su.exec(
      value
    )
  if (match == null) return null
  const literal = readCapture(match.slice(1))
  if (value.startsWith("{")) return decodeEscapedString(literal)
  // Quoted JSX attributes preserve backslashes but decode character references.
  return literal.replaceAll(
    /&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/giu,
    (entity, entityName: string) => {
      if (entityName.startsWith("#")) {
        const point =
          entityName[1].toLowerCase() === "x"
            ? Number.parseInt(entityName.slice(2), 16)
            : Number(entityName.slice(1))
        return point <= 0x10_ff_ff ? String.fromCodePoint(point) : entity
      }
      return ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" } as Record<string, string>)[
        entityName.toLowerCase()
      ]
    }
  )
}

function readCapture(captures: Array<string | undefined>): string {
  return captures.find((capture) => capture !== undefined) ?? ""
}
