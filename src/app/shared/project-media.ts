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
  // Stills taken from the project videos (the source clips are 480×848).
  { match: /m\s*resid/i, thumb: P + 'm-residence-kitchen.jpg', gallery: [P + 'm-residence-kitchen.jpg'] },
  { match: /temple/i,    thumb: P + 'temple-altar.jpg',        gallery: [P + 'temple-altar.jpg'] },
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

/** Projects with a real cover photo first; otherwise keeps the given order. */
export function photosFirst<T extends { thumb: string }>(list: T[]): T[] {
  return [...list.filter((p) => isRealPhoto(p.thumb)), ...list.filter((p) => !isRealPhoto(p.thumb))];
}


/**
 * Pictures the owner asked to take down until a replacement is supplied.
 * Stored records may still point at them, so they are blanked on read.
 */
const WITHDRAWN = new Set(['/assets/Images/main/service-temple-altars.jpg', '/assets/Images/temple_img.jpg']);

export function withoutWithdrawn<T extends { image: string; galleryImage: string }>(s: T): T {
  if (!WITHDRAWN.has(s.image) && !WITHDRAWN.has(s.galleryImage)) return s;
  return { ...s, image: WITHDRAWN.has(s.image) ? '' : s.image, galleryImage: WITHDRAWN.has(s.galleryImage) ? '' : s.galleryImage };
}
