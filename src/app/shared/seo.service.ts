import { DOCUMENT, Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute, NavigationEnd, Router } from '@angular/router';
import { filter, map } from 'rxjs/operators';
import { DEFAULT_OG_IMAGE, SITE_NAME, resolveSiteUrl } from './site.config';

export interface SeoData {
  title: string;
  description: string;
  /** Path-relative OG image; falls back to the site default. */
  image?: string;
}

/**
 * Applies per-route document title, meta description, canonical URL and Open
 * Graph / Twitter card tags. Routes declare their copy via `data.seo`.
 */
@Injectable({ providedIn: 'root' })
export class SeoService {
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private title = inject(Title);
  private meta = inject(Meta);
  private doc = inject(DOCUMENT);

  init(): void {
    this.router.events
      .pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        map(() => {
          let route = this.route;
          while (route.firstChild) route = route.firstChild;
          return route.snapshot.data['seo'] as SeoData | undefined;
        })
      )
      .subscribe((seo) => {
        if (seo) this.apply(seo, this.router.url);
      });
  }

  /**
   * Applies tags for content resolved at runtime (a project or service page),
   * where the copy is not known from the route definition.
   */
  set(seo: SeoData): void {
    this.apply(seo, this.router.url);
  }

  private apply(seo: SeoData, url: string): void {
    const origin = resolveSiteUrl(this.doc.defaultView?.location);
    const canonical = `${origin}${url.split('?')[0].split('#')[0]}`.replace(/\/$/, '') || origin;
    const image = `${origin}${seo.image ?? DEFAULT_OG_IMAGE}`;

    this.title.setTitle(seo.title);

    this.meta.updateTag({ name: 'description', content: seo.description });

    this.meta.updateTag({ property: 'og:type', content: 'website' });
    this.meta.updateTag({ property: 'og:site_name', content: SITE_NAME });
    this.meta.updateTag({ property: 'og:title', content: seo.title });
    this.meta.updateTag({ property: 'og:description', content: seo.description });
    this.meta.updateTag({ property: 'og:url', content: canonical });
    this.meta.updateTag({ property: 'og:image', content: image });

    this.meta.updateTag({ name: 'twitter:card', content: 'summary_large_image' });
    this.meta.updateTag({ name: 'twitter:title', content: seo.title });
    this.meta.updateTag({ name: 'twitter:description', content: seo.description });
    this.meta.updateTag({ name: 'twitter:image', content: image });

    this.setCanonical(canonical);
  }

  private setCanonical(href: string): void {
    let link = this.doc.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = this.doc.createElement('link');
      link.setAttribute('rel', 'canonical');
      this.doc.head.appendChild(link);
    }
    link.setAttribute('href', href);
  }
}
