import { Component, OnInit, computed, signal } from '@angular/core';
import { relativeTime } from '../shared/relative-time';

export type EnquiryStatus = 'new' | 'contacted' | 'booked' | 'done' | 'spam';

export interface Enquiry {
  id: string;
  kind: 'booking' | 'quote';
  name: string;
  phone: string | null;
  area: string | null;
  property_type: string | null;
  work: string[];
  visit_date: string | null;
  visit_slot: 'morning' | 'midday' | 'afternoon' | null;
  notes: string | null;
  lang: 'en' | 'ms';
  status: EnquiryStatus;
  created_at: string;
  updated_by: string | null;
}

const SLOTS = { morning: '9am – 12pm', midday: '12pm – 3pm', afternoon: '3pm – 6pm' };

/**
 * Site-visit bookings and quote requests sent from the website. Each one is saved
 * here before the visitor's WhatsApp opens, so nothing is lost if they never
 * press send in WhatsApp.
 */
@Component({
  selector: 'app-admin-bookings',
  standalone: true,
  templateUrl: './admin-bookings.html',
  styleUrl: './admin-bookings.css',
})
export class AdminBookingsComponent implements OnInit {
  readonly items = signal<Enquiry[]>([]);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly filter = signal<'open' | 'all'>('open');
  readonly statuses: EnquiryStatus[] = ['new', 'contacted', 'booked', 'done', 'spam'];
  readonly relativeTime = relativeTime;

  readonly shown = computed(() =>
    this.filter() === 'all' ? this.items() : this.items().filter((e) => !['done', 'spam'].includes(e.status)));
  readonly newCount = computed(() => this.items().filter((e) => e.status === 'new').length);

  async ngOnInit(): Promise<void> {
    try {
      const res = await fetch('/api/admin/enquiries', { credentials: 'same-origin' });
      if (!res.ok) throw new Error();
      this.items.set((await res.json()).items);
    } catch {
      this.error.set('Could not load bookings. Refresh to try again.');
    } finally {
      this.loading.set(false);
    }
  }

  async setStatus(e: Enquiry, status: EnquiryStatus): Promise<void> {
    const before = e.status;
    this.items.update((list) => list.map((x) => (x.id === e.id ? { ...x, status } : x)));
    const res = await fetch('/api/admin/enquiries', {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: e.id, status }),
    }).catch(() => null);
    if (!res?.ok) {
      this.items.update((list) => list.map((x) => (x.id === e.id ? { ...x, status: before } : x)));
      this.error.set('That change was not saved. Please try again.');
    }
  }

  visit(e: Enquiry): string {
    if (!e.visit_date) return '';
    const d = new Date(e.visit_date + 'T00:00:00');
    const day = d.toLocaleDateString('en-MY', { weekday: 'short', day: 'numeric', month: 'short' });
    return e.visit_slot ? `${day}, ${SLOTS[e.visit_slot]}` : day;
  }

  /** wa.me link to reply to the customer, when they left a number. */
  whatsapp(e: Enquiry): string | null {
    let digits = (e.phone ?? '').replace(/\D/g, '');
    if (!digits) return null;
    if (digits.startsWith('0')) digits = '6' + digits;
    return `https://wa.me/${digits}`;
  }
}
