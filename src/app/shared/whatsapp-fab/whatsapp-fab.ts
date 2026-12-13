import { TPipe } from '../i18n/t.pipe';
import { Component, HostListener, afterNextRender, signal } from '@angular/core';
import { IconComponent } from '../icon';
import { BUSINESS } from '../site.config';

/**
 * Persistent WhatsApp call-to-action.
 *
 * WhatsApp is the primary enquiry channel for this business, but it was only
 * reachable from the navbar and footer. This keeps it one tap away everywhere.
 *
 * Also carries a back-to-top control, which appears once the user is deep
 * enough into a page for it to be useful.
 */
@Component({
  selector: 'app-whatsapp-fab',
  standalone: true,
  imports: [TPipe, IconComponent],
  templateUrl: './whatsapp-fab.html',
  styleUrl: './whatsapp-fab.css',
})
export class WhatsappFabComponent {
  readonly whatsapp = BUSINESS.whatsapp;

  /** Back-to-top only earns its space after a meaningful scroll. */
  readonly showTop = signal(false);

  /**
   * On phones the home hero already has a big WhatsApp button, and the bubble
   * would sit on top of it. Keep the bubble out of the way until the hero has
   * scrolled off (including the time the hero is pinned for its animation).
   */
  readonly tuckedAway = signal(false);

  constructor() {
    afterNextRender(() => this.update());
  }

  /** True while a text field has focus: on phones the bubbles would sit over the field and the keyboard. */
  readonly typing = signal(false);

  @HostListener('document:focusin', ['$event'])
  @HostListener('document:focusout', ['$event'])
  onFocus(e: FocusEvent): void {
    const t = (e.type === 'focusin' ? e.target : null) as HTMLElement | null;
    this.typing.set(!!t?.matches?.('input:not([type=range]):not([type=checkbox]):not([type=radio]), textarea, select'));
  }

  @HostListener('window:scroll')
  @HostListener('window:resize')
  onScroll(): void {
    this.update();
  }

  scrollToTop(): void {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  }

  private update(): void {
    this.showTop.set(window.scrollY > window.innerHeight);
    const hero = document.getElementById('hero');
    if (!hero || window.innerWidth > 600) { this.tuckedAway.set(false); return; }
    const block = hero.parentElement?.classList.contains('pin-spacer') ? hero.parentElement : hero;
    this.tuckedAway.set(window.scrollY < block.offsetTop + block.offsetHeight - window.innerHeight * 0.6);
  }
}
