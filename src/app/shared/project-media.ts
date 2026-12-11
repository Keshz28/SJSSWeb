/**
 * Which project images are real site photos.
 *
 * The original site used generic stock pictures as project covers. They don't
 * show SJ Sunrise's own work, so the public pages treat them as "no photo yet"
 * and draw a blueprint cover instead (see PlanCoverComponent). As soon as a real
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
