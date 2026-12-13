import { RenderMode, ServerRoute } from '@angular/ssr';
import { DEFAULT_PROJECTS, DEFAULT_SERVICES } from './admin/services/data.service';
import { toSlug } from './shared/slug';

/**
 * Detail routes are prerendered from the shipped defaults, so every service and
 * project has static HTML for crawlers. Items added later through the admin
 * panel are still served — they fall through to server rendering rather than
 * returning a 404.
 */
export const serverRoutes: ServerRoute[] = [
  // The admin depends on the signed-in session (an httpOnly cookie the server
  // never sees at build time), so it renders only in the browser.
  { path: 'admin', renderMode: RenderMode.Client },
  { path: 'admin/**', renderMode: RenderMode.Client },
  {
    path: 'services/:slug',
    renderMode: RenderMode.Prerender,
    fallback: 'server' as never,
    getPrerenderParams: async () => DEFAULT_SERVICES.map((s) => ({ slug: toSlug(s) })),
  },
  {
    path: 'projects/:slug',
    renderMode: RenderMode.Prerender,
    fallback: 'server' as never,
    getPrerenderParams: async () => DEFAULT_PROJECTS.map((p) => ({ slug: toSlug(p) })),
  },
  {
    path: '**',
    renderMode: RenderMode.Prerender,
  },
];
