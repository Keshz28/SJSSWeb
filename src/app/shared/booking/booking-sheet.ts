import { TPipe } from '../i18n/t.pipe';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BookingService } from './booking.service';
import { ModalDirective } from '../modal.directive';
import { DataService } from '../../admin/services/data.service';
import { BUSINESS, SERVICE_AREAS } from '../site.config';
import { LangService } from '../i18n/lang.service';
import { saveEnquiry } from '../enquiry';

/** Site-visit hours: Monday to Saturday, 9am to 6pm (Malaysia time). */
const SLOTS = [
  { key: 'morning',   label: 'Morning',   time: '9am – 12pm' },
  { key: 'midday',    label: 'Midday',    time: '12pm – 3pm' },
  { key: 'afternoon', label: 'Afternoon', time: '3pm – 6pm' },
];
const PROPERTY = ['Terrace', 'Semi-D', 'Bungalow', 'Condo / apartment', 'Shop / office', 'Temple', 'Other'];
const DAYS_AHEAD = 12;

interface Day { iso: string; dow: string; day: string; mon: string; long: string; }

/** The next working days (Mon–Sat), starting tomorrow, in Malaysia time. */
function nextWorkingDays(n: number): Day[] {
  const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }).format(new Date()); // YYYY-MM-DD
  const [y, m, d] = ymd.split('-').map(Number);
  const out: Day[] = [];
  for (let i = 1; out.length < n && i < 30; i++) {
    const dt = new Date(Date.UTC(y, m - 1, d + i));
    if (dt.getUTCDay() === 0) continue; // Sunday
    const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...o }).format(dt);
    out.push({ iso: dt.toISOString().slice(0, 10), dow: f({ weekday: 'short' }), day: f({ day: 'numeric' }),
               mon: f({ month: 'short' }), long: f({ weekday: 'short', day: 'numeric', month: 'short' }) });
  }
  return out;
}

/**
 * "Book a free site visit": pick a day and a time window, say where and what,
 * and it opens WhatsApp with the booking written out. Nothing is stored; the
 * team confirms in the chat. Rendered once in the app shell, opened through
 * BookingService from any "Free site visit" button.
 */
@Component({
  selector: 'app-booking-sheet',
  standalone: true,
  imports: [TPipe, FormsModule, ModalDirective],
  templateUrl: './booking-sheet.html',
  styleUrl: './booking-sheet.css',
})
export class BookingSheetComponent {
  readonly booking = inject(BookingService);
  private data = inject(DataService);
  private i18n = inject(LangService);

  readonly slots = SLOTS;
  readonly property = PROPERTY;
  readonly areas = SERVICE_AREAS;
  readonly services = computed(() => this.data.services().map((s) => s.title));

  readonly days = signal<Day[]>([]);
  readonly date = signal<string | null>(null);
  readonly slot = signal<string | null>(null);
  readonly type = signal<string | null>(null);
  readonly work = signal<string[]>([]);
  area = '';
  name = '';
  notes = '';
  readonly tried = signal(false);
  readonly sentLink = signal<string | null>(null);

  constructor() {
    effect(() => {
      if (!this.booking.isOpen()) return;
      this.days.set(nextWorkingDays(DAYS_AHEAD));          // fresh every time it opens
      const p = this.booking.preset();
      if (p && !this.work().includes(p)) this.work.set([...this.work(), p]);
    });
  }

  readonly dayLabel = computed(() => {
    const d = this.days().find((x) => x.iso === this.date());
    return d ? `${this.i18n.t(d.dow)} ${d.day} ${this.i18n.t(d.mon)}` : null;
  });
  readonly slotLabel = computed(() => {
    const s = SLOTS.find((x) => x.key === this.slot());
    return s ? this.i18n.t(s.time) : null;
  });

  toggleWork(w: string): void {
    this.work.set(this.work().includes(w) ? this.work().filter((x) => x !== w) : [...this.work(), w]);
  }

  missing(): string[] {
    const m: string[] = [];
    if (!this.date()) m.push('a day');
    if (!this.slot()) m.push('a time');
    if (!this.area.trim()) m.push('your area');
    if (!this.name.trim()) m.push('your name');
    return m;
  }

  missingText(): string { return this.missing().map((m) => this.i18n.t(m)).join(', '); }

  send(): void {
    this.tried.set(true);
    if (this.missing().length) return;
    const t = (s: string) => this.i18n.t(s);
    const lines = [
      t('Hi SJ Sunrise! I would like to book a free site visit.'),
      `${t('Date')}: ${this.dayLabel()}`,
      `${t('Time')}: ${this.slotLabel()}`,
      `${t('Area')}: ${this.area.trim()}`,
      this.type() ? `${t('Property')}: ${t(this.type()!)}` : '',
      this.work().length ? `${t('Work needed')}: ${this.work().map(t).join(', ')}` : '',
      this.notes.trim() ? `${t('Notes')}: ${this.notes.trim()}` : '',
      `${t('Name')}: ${this.name.trim()}`,
    ].filter(Boolean);
    const link = `${BUSINESS.whatsapp}?text=${encodeURIComponent(lines.join('\n'))}`;
    this.sentLink.set(link);
    window.open(link, '_blank', 'noopener');
    saveEnquiry({
      kind: 'booking',
      name: this.name.trim(),
      area: this.area.trim(),
      propertyType: this.type() ?? undefined,
      work: this.work(),
      visitDate: this.date()!,
      visitSlot: this.slot() as 'morning' | 'midday' | 'afternoon',
      notes: this.notes.trim() || undefined,
      lang: this.i18n.lang(),
    });
  }

  close(): void {
    this.booking.close();
    if (this.sentLink()) this.reset();
  }

  reset(): void {
    this.date.set(null); this.slot.set(null); this.type.set(null); this.work.set([]);
    this.area = ''; this.name = ''; this.notes = '';
    this.tried.set(false); this.sentLink.set(null);
  }
}
