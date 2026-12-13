import { DOCUMENT, Injectable, PLATFORM_ID, inject, isDevMode, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { MS } from './ms';

export type Lang = 'en' | 'ms';
const STORAGE_KEY = 'sjss-lang';

/**
 * English / Bahasa Malaysia for the public site.
 *
 * English text stays in the templates as written and doubles as the lookup key;
 * BM comes from the dictionary in ./ms.ts. Anything without a BM entry falls
 * back to English, so a new or admin-edited sentence never shows blank.
 * Prerendered pages are English; a saved BM choice switches after load.
 */
@Injectable({ providedIn: 'root' })
export class LangService {
  private doc = inject(DOCUMENT);
  private browser = isPlatformBrowser(inject(PLATFORM_ID));

  readonly lang = signal<Lang>('en');

  constructor() {
    if (!this.browser) return;
    try { if (localStorage.getItem(STORAGE_KEY) === 'ms') this.set('ms'); } catch { /* private mode */ }
  }

  set(lang: Lang): void {
    this.lang.set(lang);
    this.doc.documentElement.lang = lang === 'ms' ? 'ms' : 'en';
    if (this.browser) { try { localStorage.setItem(STORAGE_KEY, lang); } catch { /* ignore */ } }
  }

  /** Translate `en` (the English text) into the current language. `{name}` placeholders are filled from `params`. */
  t(en: string | null | undefined, params?: Record<string, string | number>): string {
    let out = en ?? '';
    if (this.lang() === 'ms' && out.trim()) {
      const hit = MS[out.trim()];
      if (hit !== undefined) out = hit;
      else if (this.browser && isDevMode()) {
        // Dev only: window.__missingBM lists every sentence still without a BM entry.
        const w = this.doc.defaultView as unknown as { __missingBM?: Set<string> };
        (w.__missingBM ??= new Set()).add(out.trim());
      }
    }
    if (params) for (const k in params) out = out.split(`{${k}}`).join(String(params[k]));
    return out;
  }
}
