import {
  Directive,
  ElementRef,
  OnDestroy,
  afterNextRender,
  inject,
  output,
} from '@angular/core';
import { DOCUMENT } from '@angular/core';

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'video[controls]',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

/**
 * Makes a dialog usable without a mouse.
 *
 * - Escape closes it (emits `dismiss`)
 * - Tab is trapped inside the dialog
 * - Focus moves in on open and returns to the trigger on close
 * - Background scrolling is locked while open
 *
 * Apply to the dialog panel itself, not the backdrop:
 *   <div class="modal-content" appModal (dismiss)="closeModal()">
 */
@Directive({
  selector: '[appModal]',
  standalone: true,
  host: {
    role: 'dialog',
    'aria-modal': 'true',
    tabindex: '-1',
    '(keydown)': 'onKeydown($event)',
  },
})
export class ModalDirective implements OnDestroy {
  private el = inject<ElementRef<HTMLElement>>(ElementRef);
  private doc = inject(DOCUMENT);

  /** Emitted when the user presses Escape. */
  readonly dismiss = output<void>();

  private previouslyFocused: HTMLElement | null = null;

  constructor() {
    afterNextRender(() => {
      this.previouslyFocused = this.doc.activeElement as HTMLElement | null;
      this.doc.body.classList.add('modal-open');
      this.focusFirst();
    });
  }

  ngOnDestroy(): void {
    this.doc.body.classList.remove('modal-open');
    // Return focus to whatever opened the dialog so keyboard users keep place.
    this.previouslyFocused?.focus?.();
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.dismiss.emit();
      return;
    }

    if (event.key !== 'Tab') return;

    const items = this.focusable();
    if (items.length === 0) {
      event.preventDefault();
      return;
    }

    const first = items[0];
    const last = items[items.length - 1];
    const active = this.doc.activeElement;

    if (event.shiftKey && (active === first || active === this.el.nativeElement)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  private focusable(): HTMLElement[] {
    return Array.from(this.el.nativeElement.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
      (node) => node.offsetParent !== null || node.getClientRects().length > 0
    );
  }

  private focusFirst(): void {
    const items = this.focusable();
    (items[0] ?? this.el.nativeElement).focus();
  }
}
