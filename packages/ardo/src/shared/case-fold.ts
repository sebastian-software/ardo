/**
 * Fold a name so that names a case-insensitive file system treats as one are equal: letter case,
 * including Unicode pairs such as `Σ`, `σ`, and `ς` or `ß` and `ẞ`, and composed versus decomposed
 * accents. It may fold more than a file system does, such as `ss` and `ß`, which only makes the
 * collision checks stricter.
 */
export function foldCase(value: string): string {
  return value.normalize("NFC").toLowerCase().toUpperCase().toLowerCase()
}
