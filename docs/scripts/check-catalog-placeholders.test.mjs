import assert from "node:assert/strict"
import { test } from "node:test"

import { parsePo, placeholderIssues } from "./check-catalog-placeholders.mjs"

test("placeholders with children must not become self-closing", () => {
  assert.deepEqual(
    placeholderIssues(
      "See <0>Deployment</0> for the supported workflows.",
      "Voir <0/> pour les workflows."
    ),
    ["<0>…</0> became self-closing <0/>"]
  )
})

test("words must not be glued to placeholders", () => {
  assert.deepEqual(placeholderIssues("<0/> from <1/>", "<0/> from<1/>"), [
    "text before <1/> lost its space",
  ])
  assert.deepEqual(placeholderIssues("<0/> redirect entries", "Einträge in<0/>"), [
    "text before <0/> lost its space",
  ])
  assert.deepEqual(
    placeholderIssues("See <0>Deployment</0> for more.", "<0>Deployment</0>zeigt mehr."),
    ["text after </0> lost its space"]
  )
  assert.deepEqual(placeholderIssues("<0>Deployment</0>", "<0> Deployment</0>"), [
    "text after <0> gained a space",
  ])
})

test("separators and adjacent placeholders must keep the source's space", () => {
  assert.deepEqual(placeholderIssues("<0/>, <1/>", "<0/>,<1/>"), [
    "text before <1/> lost its space",
  ])
  assert.deepEqual(placeholderIssues("Type: <0/>", "Typ:<0/>"), ["text before <0/> lost its space"])
  assert.deepEqual(placeholderIssues("<0>Type:</0> <1/>", "<0>Typ:</0><1/>"), [
    "text after </0> lost its space",
    "text before <1/> lost its space",
  ])
})

test("reordered placeholders, punctuation, and compounds are accepted", () => {
  assert.deepEqual(placeholderIssues("<0/> and <1/>", "<1/> und <0/>"), [])
  assert.deepEqual(placeholderIssues("<0>The <1/> prop</0>: hues", "<0><1/>-Prop:</0> Farben"), [])
  assert.deepEqual(placeholderIssues("Run <0/>, then <1/>.", "Führe <0/> aus, dann <1/>."), [])
  assert.deepEqual(placeholderIssues("<0>Type:</0> <1/>", "<0>Type :</0> <1/>"), [])
  assert.deepEqual(placeholderIssues("the <0/> attribute", "das <0/>-Attribut"), [])
  assert.deepEqual(placeholderIssues("Use <0/>.", "Nutze <0/>."), [])
  assert.deepEqual(placeholderIssues("Use <0/>.", ""), [])
})

test("PO parsing joins continuation lines and skips obsolete entries", () => {
  const entries = parsePo(`msgid ""
msgstr ""
"Language: de\\n"

#: guide.mdx
msgid ""
"See <0>Deployment</0> "
"for details."
msgstr "Siehe <0>Deployment</0>."

#~ msgid "Old"
#~ msgstr "Alt"
`)
  assert.deepEqual(
    entries.map(({ msgid, msgstr }) => [msgid, msgstr]),
    [
      ["", "Language: de\n"],
      ["See <0>Deployment</0> for details.", "Siehe <0>Deployment</0>."],
    ]
  )
})
