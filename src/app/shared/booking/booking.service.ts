import { Injectable, signal } from '@angular/core';

/** Opens and closes the site-wide "Book a free site visit" panel. */
@Injectable({ providedIn: 'root' })
export class BookingService {
  readonly isOpen = signal(false);
  /** Optional service to pre-tick, e.g. when opened from a service page. */
  readonly preset = signal<string | null>(null);

  open(service: string | null = null, event?: Event): void {
    event?.preventDefault();   // the triggers are WhatsApp links, kept as a no-JS fallback
    this.preset.set(service);
    this.isOpen.set(true);
  }
  close(): void { this.isOpen.set(false); }
}
