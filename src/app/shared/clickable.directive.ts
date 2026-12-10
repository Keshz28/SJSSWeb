import { Directive, ElementRef, inject } from '@angular/core';

/**
 * Makes a non-semantic element that carries a (click) handler usable from the
 * keyboard: exposes it as a button, puts it in the tab order, and activates it
 * on Enter or Space.
 *
 * Enter/Space dispatch a real click, so the element's existing (click) binding
 * is the single source of truth for what activation does.
 *
 * Prefer a real <button> when the styling allows it; this is for card-shaped
 * surfaces where a button element would fight the layout.
 */
@Directive({
  selector: '[appClickable]',
  standalone: true,
  host: {
    role: 'button',
    tabindex: '0',
    '(keydown)': 'onKeydown($event)',
  },
})
export class ClickableDirective {
  private el = inject<ElementRef<HTMLElement>>(ElementRef);

  onKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter' && event.key !== ' ' && event.key !== 'Spacebar') return;

    // Space would otherwise scroll the page.
    event.preventDefault();
    this.el.nativeElement.click();
  }
}
