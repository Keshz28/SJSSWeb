import { TPipe } from '../../shared/i18n/t.pipe';
import {
  Component, DestroyRef, ElementRef, computed, effect, inject, signal, viewChild, afterNextRender,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ThemeService } from '../../shared/theme.service';
import { DataService } from '../../admin/services/data.service';
import { toSlug } from '../../shared/slug';
import { BUSINESS } from '../../shared/site.config';
import { LangService } from '../../shared/i18n/lang.service';

/** What we would do in each room: a tip, plus DataService service ids. */
const ROOM_WORK: Record<string, { tip: string; ids: number[] }> = {
  'Living Room':  { tip: 'Feature walls, false ceilings, lighting and a fresh coat throughout.', ids: [3, 4, 6] },
  'Kitchen':      { tip: 'Cabinets, worktops, wet works, gas and water points.', ids: [3, 4] },
  'Dining':       { tip: 'Flooring, pendant lighting points and built-ins.', ids: [3, 4] },
  'Bedroom 1':    { tip: 'Wardrobes, aircond, power points and flooring.', ids: [3, 6, 4] },
  'Bedroom 2':    { tip: 'Wardrobes, aircond, power points and flooring.', ids: [3, 6, 4] },
  'Bedroom 3':    { tip: 'Wardrobes, aircond, power points and flooring.', ids: [3, 6, 4] },
  'Bedroom 4':    { tip: 'Wardrobes, aircond, power points and flooring.', ids: [3, 6, 4] },
  'Toilet 1':     { tip: 'Waterproofing, retiling, sanitary fittings, leak repair.', ids: [4, 3, 2] },
  'Toilet 2':     { tip: 'Waterproofing, retiling, sanitary fittings, leak repair.', ids: [4, 3, 2] },
  'Laundry Area': { tip: 'Water points, drainage and a proper wet-area finish.', ids: [4, 3] },
  'Store':        { tip: 'Shelving, ventilation and routine upkeep.', ids: [2] },
  'Front Porch':  { tip: 'Porch tiling, awnings, gates and garden.', ids: [3, 5, 1] },
  'Side Yard':    { tip: 'Landscaping, drainage and outdoor cleaning.', ids: [5, 2] },
  'Corridor':     { tip: 'Lighting points and finishing touches.', ids: [4, 2] },
  'Passage':      { tip: 'Lighting points and finishing touches.', ids: [4, 2] },
};
/**
 * The finish picker. Keys must match FINISHES in public/house/vincent-house.html.
 * `swatch` is a CSS background used for the little preview tile.
 */
type Part = 'floor' | 'walls' | 'top';
interface FinishOption { key: string; label: string; swatch: string; }
interface FinishPart { part: Part; label: string; room: string; options: FinishOption[]; }
const FINISHES: FinishPart[] = [
  { part: 'floor', label: 'Flooring', room: 'Living Room', options: [
    { key: 'oak',       label: 'Light oak',      swatch: 'repeating-linear-gradient(90deg,#d6b68b 0 14px,#c9a676 14px 16px,#dcbf96 16px 30px,#c9a676 30px 32px)' },
    { key: 'walnut',    label: 'Dark walnut',    swatch: 'repeating-linear-gradient(90deg,#5a3c29 0 14px,#3f2a1d 14px 16px,#644431 16px 30px,#3f2a1d 30px 32px)' },
    { key: 'marble',    label: 'Marble tiles',   swatch: 'linear-gradient(135deg,transparent 40%,rgba(120,112,104,.45) 42%,transparent 46%),linear-gradient(#f1eee9,#e4e0d9)' },
    { key: 'porcelain', label: 'Grey porcelain', swatch: 'linear-gradient(#9b978f 0 0) 50% 0/2px 100% no-repeat,linear-gradient(#9b978f 0 0) 0 50%/100% 2px no-repeat,#bdbab4' },
  ]},
  { part: 'walls', label: 'Wall colour', room: 'Living Room', options: [
    { key: 'white', label: 'Warm white', swatch: '#f2efe9' },
    { key: 'sage',  label: 'Sage',       swatch: '#c9d2bd' },
    { key: 'sand',  label: 'Sand',       swatch: '#e2d5c1' },
    { key: 'grey',  label: 'Soft grey',  swatch: '#d2d3d0' },
    { key: 'clay',  label: 'Clay',       swatch: '#e3c6b4' },
  ]},
  { part: 'top', label: 'Kitchen top', room: 'Kitchen', options: [
    { key: 'quartz',  label: 'White quartz',  swatch: '#f4f2ed' },
    { key: 'marble',  label: 'Marble',        swatch: 'linear-gradient(120deg,transparent 45%,rgba(120,112,104,.5) 47%,transparent 50%),#f3f0eb' },
    { key: 'granite', label: 'Black granite', swatch: 'radial-gradient(circle at 30% 40%,rgba(255,255,255,.35) 0 1px,transparent 2px) 0 0/7px 7px,radial-gradient(circle at 70% 70%,rgba(200,170,120,.4) 0 1px,transparent 2px) 0 0/9px 9px,#1c1b1a' },
    { key: 'wood',    label: 'Solid wood',    swatch: 'repeating-linear-gradient(100deg,#c48d58 0 6px,#b37c49 6px 8px)' },
  ]},
];

const CHIPS = ['Living Room', 'Kitchen', 'Dining', 'Bedroom 1', 'Toilet 1', 'Laundry Area', 'Front Porch'];
// Points at the clean URL (skips Vercel's .html redirect). Bump v= to make
// browsers fetch a fresh copy: before 2026-12-17 this page was served with
// X-Frame-Options: DENY, and Vercel's 304 replies don't replace that cached
// header, so old copies kept refusing to load in the frame.
const HOUSE_URL = '/house/vincent-house?embed=1&v=2';

/**
 * The interactive 3D walkthrough of Vincent House plus the room explorer.
 *
 * The 3D scene is a standalone page (public/house/vincent-house.html, Three.js
 * from a CDN) in an iframe, loaded only when the section nears the viewport.
 * The two talk over postMessage: we send {type:'room'|'evening'}, it sends
 * {type:'ready'|'room'}. A cover sits over the frame until clicked, so the 3D
 * controls never hijack page scrolling, and returns once the frame leaves view.
 */
@Component({
  selector: 'app-house-tour',
  standalone: true,
  imports: [TPipe, RouterLink],
  templateUrl: './house-tour.html',
  styleUrl: './house-tour.css',
})
export class HouseTourComponent {
  private theme = inject(ThemeService);
  private data = inject(DataService);
  private sanitizer = inject(DomSanitizer);
  private frameRef = viewChild<ElementRef<HTMLIFrameElement>>('frame');
  private host = inject(ElementRef<HTMLElement>);
  private destroyRef = inject(DestroyRef);
  private i18n = inject(LangService);

  readonly chips = CHIPS;
  readonly finishes = FINISHES;
  readonly tab = signal<'rooms' | 'finishes'>('rooms');
  readonly picks = signal<Partial<Record<Part, string>>>({});

  /** "Hi SJ Sunrise, I tried these finishes…" as a ready-to-send WhatsApp link. */
  readonly picksLink = computed(() => {
    const p = this.picks();
    const lines = FINISHES
      .filter((f) => p[f.part])
      .map((f) => `• ${this.i18n.t(f.label)}: ${this.i18n.t(f.options.find((o) => o.key === p[f.part])?.label)}`);
    if (!lines.length) return null;
    const text = `${this.i18n.t('Hi SJ Sunrise! I tried these finishes in the 3D house on your website:')}\n${lines.join('\n')}\n${this.i18n.t('Can you quote me for something like this?')}`;
    return `${BUSINESS.whatsapp}?text=${encodeURIComponent(text)}`;
  });
  readonly src = signal<SafeResourceUrl | null>(null);
  readonly covered = signal(true);
  readonly room = signal<string | null>(null);
  private ready = false;

  readonly work = computed(() => {
    const r = this.room();
    const w = r ? ROOM_WORK[r] : undefined;
    if (!w) return null;
    const services = this.data.services();
    return {
      tip: w.tip,
      services: w.ids
        .map((id) => services.find((s) => s.id === id))
        .filter((s) => !!s)
        .map((s) => ({ title: s.title, slug: toSlug(s) })),
    };
  });

  constructor() {
    // Dark mode = evening in the house.
    effect(() => {
      const evening = this.theme.theme() === 'dark' ? 1 : 0;
      this.post({ type: 'evening', value: evening });
    });

    afterNextRender(() => {
      const el = this.host.nativeElement as HTMLElement;
      const near = new IntersectionObserver(([e]) => { if (e.isIntersecting) { this.load(); near.disconnect(); } }, { rootMargin: '120% 0px' });
      near.observe(el);
      const away = new IntersectionObserver(([e]) => { if (!e.isIntersecting) this.covered.set(true); });
      const frameBox = el.querySelector('.tour-frame');
      if (frameBox) away.observe(frameBox);

      const onMessage = (e: MessageEvent) => {
        if (e.origin !== location.origin) return;
        const d = e.data || {};
        if (d.src !== 'house') return;
        if (d.type === 'ready') {
          this.ready = true;
          this.post({ type: 'evening', value: this.theme.theme() === 'dark' ? 1 : 0 });
          // Anything clicked while the house was still loading.
          for (const [part, value] of Object.entries(this.picks())) this.post({ type: 'finish', part, value });
          const r = this.room(); if (r) this.post({ type: 'room', name: r });
        }
        if (d.type === 'room' && d.name) this.room.set(d.name);
      };
      window.addEventListener('message', onMessage);
      this.destroyRef.onDestroy(() => { near.disconnect(); away.disconnect(); window.removeEventListener('message', onMessage); });
    });
  }

  load(): void {
    if (this.src()) return;
    const url = `${HOUSE_URL}&theme=${this.theme.theme()}`;
    this.src.set(this.sanitizer.bypassSecurityTrustResourceUrl(url));
  }

  explore(): void {
    this.load();
    this.covered.set(false);
    this.frameRef()?.nativeElement.focus();
  }

  pick(name: string): void {
    this.load();
    this.covered.set(false);
    this.room.set(name);
    this.post({ type: 'room', name });
  }

  pickFinish(f: FinishPart, key: string): void {
    this.load();
    this.covered.set(false);
    const next = { ...this.picks() };
    if (next[f.part] === key) delete next[f.part]; else next[f.part] = key;   // tap again to undo
    this.picks.set(next);
    this.post({ type: 'finish', part: f.part, value: next[f.part] ?? null });
    if (this.room() !== f.room) { this.room.set(f.room); this.post({ type: 'room', name: f.room }); }
  }

  labelFor(f: FinishPart, key: string): string {
    return f.options.find((o) => o.key === key)?.label ?? '';
  }

  resetFinishes(): void {
    this.picks.set({});
    this.post({ type: 'finishReset' });
  }

  private post(msg: Record<string, unknown>): void {
    const win = this.frameRef()?.nativeElement.contentWindow;
    if (this.ready && win) win.postMessage({ src: 'site', ...msg }, location.origin);
  }
}
