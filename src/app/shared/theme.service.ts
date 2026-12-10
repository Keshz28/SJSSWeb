import { DOCUMENT, Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'sjss-theme';

/**
 * Light ("sunrise") / dark ("sunset") theme for the public site.
 *
 * The first paint is handled by the inline script in index.html, which sets
 * <html data-theme> from the saved choice or the device setting. This service
 * picks that value up after boot and owns every change from then on. Colours
 * live only in the tokens in styles.css, so switching just flips the attribute.
 * The admin panel ignores it (.admin-shell pins the light tokens).
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private doc = inject(DOCUMENT);
  private browser = isPlatformBrowser(inject(PLATFORM_ID));

  readonly theme = signal<Theme>('light');

  constructor() {
    if (this.browser) {
      this.theme.set(this.doc.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light');
    }
  }

  /**
   * Switch theme. With `origin` (the toggle's centre, in viewport px) the new
   * theme is revealed as a circle growing from that point, where the browser
   * supports View Transitions and the visitor allows motion.
   */
  toggle(origin?: { x: number; y: number }): void {
    const next: Theme = this.theme() === 'dark' ? 'light' : 'dark';
    const doc = this.doc as Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void> } };
    const win = this.doc.defaultView;
    const reduce = win?.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!origin || !doc.startViewTransition || reduce || !win) {
      this.apply(next);
      return;
    }
    const { x, y } = origin;
    const end = Math.hypot(Math.max(x, win.innerWidth - x), Math.max(y, win.innerHeight - y));
    doc.startViewTransition(() => this.apply(next)).ready.then(() => {
      this.doc.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${end}px at ${x}px ${y}px)`] },
        { duration: 750, easing: 'cubic-bezier(.7,0,.2,1)', pseudoElement: '::view-transition-new(root)' },
      );
    });
  }

  private apply(t: Theme): void {
    this.theme.set(t);
    this.doc.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem(STORAGE_KEY, t); } catch { /* private mode */ }
  }
}
