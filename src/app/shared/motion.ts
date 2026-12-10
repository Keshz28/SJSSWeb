/**
 * Lazy loader for the animation libraries. GSAP, ScrollTrigger and Lenis are
 * only fetched in the browser, by pages that animate, so they never touch
 * server rendering or the first-load bundle of other routes.
 */
export async function loadMotion() {
  const [{ gsap }, { ScrollTrigger }, { default: Lenis }] = await Promise.all([
    import('gsap'),
    import('gsap/ScrollTrigger'),
    import('lenis'),
  ]);
  gsap.registerPlugin(ScrollTrigger);
  return { gsap, ScrollTrigger, Lenis };
}

export type Motion = Awaited<ReturnType<typeof loadMotion>>;

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
