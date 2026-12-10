/**
 * Turns a file, folder, or route name into a display title: `_` and `-`
 * become spaces, and the first letter of each word is capitalized.
 *
 * Word starts are Unicode-aware, so `einführung` becomes `Einführung` and
 * `über-uns` becomes `Über Uns`. A letter right after another letter, a
 * number, a combining mark, or an apostrophe continues the word.
 */
export function formatTitleFromName(name: string): string {
  return name
    .replaceAll(/[_-]/gu, " ")
    .replaceAll(/(?<![\p{L}\p{M}\p{N}'’])\p{L}/gu, (letter) => letter.toUpperCase())
}
