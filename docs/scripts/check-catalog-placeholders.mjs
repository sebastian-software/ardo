import { readFile, readdir } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const placeholderPattern = /<(\/?)(\d+)(\/?)>/g

function unquote(line) {
  return JSON.parse(line.slice(line.indexOf('"')))
}

/** Read active (non-obsolete) msgid/msgstr pairs from a PO catalog. */
export function parsePo(source) {
  const entries = []
  let entry = {}
  let field
  const flush = () => {
    if (entry.msgid !== undefined && entry.msgstr !== undefined) entries.push(entry)
    entry = {}
    field = undefined
  }
  for (const [index, line] of source.split("\n").entries()) {
    if (line.trim() === "") {
      flush()
      continue
    }
    if (line.startsWith("#")) continue
    const keyword = /^(msgctxt|msgid|msgstr)\s/.exec(line)
    if (keyword) {
      if (keyword[1] === "msgid" && entry.msgid !== undefined) flush()
      field = keyword[1]
      entry[field] = unquote(line)
      if (field === "msgid") entry.line = index + 1
    } else if (line.startsWith('"') && field) {
      entry[field] += unquote(line)
    }
  }
  flush()
  return entries
}

/** Describe the text on one side of a placeholder. */
function neighbor(message, index, side) {
  const character = message[index]
  if (character === undefined) return "edge"
  if (/\s/u.test(character)) return "space"
  if (/[\p{L}\p{N}]/u.test(character)) return "word"
  // The edge of a placeholder's children counts as an edge, e.g. "<0><1/> prop</0>".
  if (
    side === "before"
      ? /<\d+>$/.test(message.slice(0, index + 1))
      : /^<\/\d+>/.test(message.slice(index))
  )
    return "edge"
  if (
    side === "before"
      ? /<\/?\d+\/?>$/.test(message.slice(0, index + 1))
      : /^<\d+\/?>/.test(message.slice(index))
  )
    return "tag"
  // A list or label separator directly before a placeholder, e.g. "a,<1/>" or "Typ:<1/>".
  if (side === "before" && /[,;:]/.test(character)) return "separator"
  return "other"
}

function placeholders(message) {
  const found = new Map()
  for (const match of message.matchAll(placeholderPattern)) {
    const [tag, closing, id, selfClosing] = match
    const kind = selfClosing ? "self" : closing ? "close" : "open"
    const key = `${kind}:${id}`
    if (found.has(key)) continue
    found.set(key, {
      tag,
      before: neighbor(message, match.index - 1, "before"),
      after: neighbor(message, match.index + tag.length, "after"),
    })
  }
  return found
}

/** Whether the translation glues text to a placeholder that the source separates. */
function lostSpace(expected, actual) {
  if (expected === "space") return ["word", "tag", "separator"].includes(actual)
  if (expected === "edge") return actual === "word" || actual === "separator"
  return false
}

/**
 * Compare one translation with its source message. Reports placeholders whose
 * children were dropped, and words glued to (or split from) a placeholder.
 */
export function placeholderIssues(msgid, msgstr) {
  if (!msgstr) return []
  const issues = []
  const source = placeholders(msgid)
  const translation = placeholders(msgstr)
  for (const [key, { tag }] of source) {
    const [kind, id] = key.split(":")
    if (kind === "open" && translation.has(`self:${id}`))
      issues.push(`<${id}>…</${id}> became self-closing <${id}/>`)
    else if (kind === "self" && translation.has(`open:${id}`)) issues.push(`${tag} gained children`)
  }
  for (const [key, expected] of source) {
    const actual = translation.get(key)
    if (!actual) continue
    for (const side of ["before", "after"]) {
      const label = `${side === "before" ? "text before" : "text after"} ${expected.tag}`
      // Glued text renders as one token, e.g. "in<code>x</code>" or "<code>a</code>,<code>b</code>".
      if (lostSpace(expected[side], actual[side])) issues.push(`${label} lost its space`)
      else if (actual[side] === "space" && expected[side] === "word")
        issues.push(`${label} gained a space`)
    }
  }
  return issues
}

export async function checkCatalogs(directories) {
  const problems = []
  for (const directory of directories) {
    for (const file of (await readdir(directory)).filter((name) => name.endsWith(".po")).sort()) {
      const filename = path.join(directory, file)
      for (const { msgid, msgstr, line } of parsePo(await readFile(filename, "utf8"))) {
        for (const issue of placeholderIssues(msgid, msgstr))
          problems.push(`${filename}:${line}: ${issue}\n  msgid:  ${msgid}\n  msgstr: ${msgstr}`)
      }
    }
  }
  return problems
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const docs = fileURLToPath(new URL("../", import.meta.url))
  const problems = await checkCatalogs([
    path.join(docs, "app/i18n"),
    path.join(docs, "app/i18n/guides"),
  ])
  if (problems.length > 0) {
    console.error(problems.join("\n\n"))
    console.error(`\n${problems.length} placeholder problem(s) in translation catalogs.`)
    process.exit(1)
  }
  console.log("Translation placeholders keep their children and surrounding spacing.")
}
