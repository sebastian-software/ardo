/**
 * Fold a name so that names a case-insensitive file system treats as one are equal: letter case,
 * including Unicode pairs such as `Σ`, `σ`, and `ς`, and composed versus decomposed accents.
 */
export function foldCase(value: string): string {
  return value.normalize("NFC").toUpperCase().toLowerCase()
}
