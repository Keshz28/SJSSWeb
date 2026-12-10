/**
 * URL slugs for content that is stored with numeric ids.
 *
 * Slugs are derived from the title rather than stored, so existing Firestore
 * records need no migration. The id is appended to keep them unique and stable
 * even if two items share a title.
 */

export function slugify(title: string): string {
  return title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

export function toSlug(item: { id: number; title: string }): string {
  const base = slugify(item.title);
  return base ? `${base}-${item.id}` : String(item.id);
}

/** Resolves a slug back to an item, tolerating a renamed title. */
export function findBySlug<T extends { id: number; title: string }>(
  items: readonly T[],
  slug: string
): T | undefined {
  const exact = items.find((item) => toSlug(item) === slug);
  if (exact) return exact;

  // Fall back to the trailing id so old links survive a title change.
  const id = Number(slug.split('-').pop());
  return Number.isFinite(id) ? items.find((item) => item.id === id) : undefined;
}
