import { createHash } from "node:crypto"

type SluggedPage = { slug: string; tag: string }

/** The route scanner mounts these at the folder itself, so an operation can't use them. */
const folderIndexSlugs = new Set(["home", "index"])

/**
 * Lowercase ASCII slug. Diacritics are dropped (`Über` becomes `uber`), and a
 * value without any Latin letters or digits returns an empty string.
 */
export function slugify(value: string): string {
  return value
    .normalize("NFKD")
    .replaceAll(/\p{M}/gu, "")
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/gu, "-")
    .replaceAll(/^-|-$/gu, "")
}

/**
 * Gives every distinct tag name its own folder. Names without Latin letters or
 * digits get a stable hash, and names that share a slug, such as `Pets` and
 * `pets`, get numeric suffixes in spec order.
 */
export function createTagSlugger(): (tag: string) => string {
  const slugs = new Map<string, string>()
  const used = new Set<string>()
  return (tag) => {
    const known = slugs.get(tag)
    if (known != null) return known
    const base = slugify(tag) || `tag-${createHash("sha256").update(tag).digest("hex").slice(0, 8)}`
    let slug = base
    for (let suffix = 2; used.has(slug); suffix++) slug = `${base}-${suffix}`
    slugs.set(tag, slug)
    used.add(slug)
    return slug
  }
}

/**
 * Different operations can share a slug, such as `GET /pets/{petId}` and
 * `GET /pets/petId`. The first one in spec order keeps it, and later ones get
 * the next free numeric suffix, so every operation keeps its own page. `index`
 * and `home` always get a suffix, since they would replace the tag's folder.
 */
export function disambiguateSlugs(pages: SluggedPage[]): void {
  const taken = new Set(pages.map((page) => pageKey(page)))
  const assigned = new Set<string>()
  for (const page of pages) {
    if (assigned.has(pageKey(page)) || folderIndexSlugs.has(page.slug)) {
      const base = page.slug
      let suffix = 2
      do page.slug = `${base}-${suffix++}`
      while (taken.has(pageKey(page)))
      taken.add(pageKey(page))
    }
    assigned.add(pageKey(page))
  }
}

export function pageKey(page: SluggedPage): string {
  return `${page.tag}/${page.slug}`
}
