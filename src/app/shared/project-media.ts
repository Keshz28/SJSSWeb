/**
 * Which project images are real site photos.
 *
 * The original site used generic stock pictures as project covers. They don't
 * show SJ Sunrise's own work, so the public pages treat them as "no photo yet"
 * and draw a project datasheet cover instead (see SpecCoverComponent). As soon as a real
 * photo is uploaded in Admin → Projects, it replaces the blueprint automatically.
 */
const STOCK_IMAGES = new Set([
  '/assets/Images/renovation_img.jpg',
  '/assets/Images/temple_img.jpg',
  '/assets/Images/image1.jpg',
  '/assets/Images/Reno.jpg',
  '/assets/Images/engineringjobs_img.jpg',
  '/assets/Images/services_img.jpg',
  '/assets/Images/maintanance_img.jpg',
  '/assets/Images/plumbing_img.jpg',
  '/assets/Images/cleaning_img.jpg',
  '/assets/Images/aircond_img.jpg',
  '/assets/Images/main/service-temple-altars.jpg',
]);

/** True when `url` is a real photo of the job (not empty, not a stock picture). */
export function isRealPhoto(url: string | null | undefined): boolean {
  const u = (url ?? '').trim();
  return u.length > 0 && !STOCK_IMAGES.has(u);
}

/**
 * Real site photos shipped with the website, matched to projects by title.
 *
 * Used when the admin's record for that project has no real photo of its own,
 * so the photos show up without anyone having to re-upload them. Once a real
 * cover is uploaded in Admin → Projects, that one wins.
 */
const P = '/assets/Images/projects/';
const SITE_PHOTOS: { match: RegExp; thumb: string; gallery: string[] }[] = [
  {
    match: /alamanda/i,
    thumb: P + 'alamanda-living.jpg',
    gallery: ['alamanda-living.jpg', 'alamanda-living-feature.jpg', 'alamanda-kitchen.jpg',
              'alamanda-stair-mural.jpg', 'alamanda-porch.jpg', 'alamanda-after.jpg'].map((f) => P + f),
  },
];

export function withSitePhotos<T extends { title: string; thumb: string; gallery: { type: string; url: string }[] }>(p: T): T {
  const s = SITE_PHOTOS.find((x) => x.match.test(p.title));
  if (!s) return p;
  const have = new Set(p.gallery.map((g) => g.url));
  const extra = s.gallery.filter((u) => !have.has(u)).map((url) => ({ type: 'image', url }));
  return {
    ...p,
    thumb: isRealPhoto(p.thumb) ? p.thumb : s.thumb,
    gallery: [...extra, ...p.gallery] as T['gallery'],
  };
}

/** Real photos first, then 3D-illustrated projects, then datasheet covers; stable otherwise. */
export function photosFirst<T extends { id: number; thumb: string; category?: string }>(list: T[]): T[] {
  const rank = (p: T) => (isRealPhoto(p.thumb) ? 0 : illustrationFor(p) ? 1 : 2);
  return list.map((p, i) => ({ p, i })).sort((a, b) => rank(a.p) - rank(b.p) || a.i - b.i).map((x) => x.p);
}

/**
 * 3D illustrations rendered from the Vincent House model (public/house, ?shot=…).
 * Shown, clearly labelled, on Residential projects that have no site photo yet.
 * The model is a house, so other categories keep the datasheet cover.
 */
const ILLUSTRATIONS = ['living', 'cutaway', 'dining', 'kitchen'].map((n) => `/assets/Images/illustrations/house-${n}.jpg`);

export function illustrationFor(p: { id: number; thumb?: string; category?: string }): string | null {
  if (isRealPhoto(p.thumb) || p.category !== 'Residential') return null;
  return ILLUSTRATIONS[Math.abs(p.id) % ILLUSTRATIONS.length];
}
