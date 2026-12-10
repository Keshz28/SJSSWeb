import {
  Component, DestroyRef, ElementRef, computed, effect, inject, signal, viewChild, afterNextRender,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ThemeService } from '../../shared/theme.service';
import { DataService } from '../../admin/services/data.service';
import { toSlug } from '../../shared/slug';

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
const CHIPS = ['Living Room', 'Kitchen', 'Dining', 'Bedroom 1', 'Toilet 1', 'Laundry Area', 'Front Porch'];
const HOUSE_URL = '/house/vincent-house.html?embed=1';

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
  imports: [RouterLink],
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

  readonly chips = CHIPS;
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

  private post(msg: Record<string, unknown>): void {
    const win = this.frameRef()?.nativeElement.contentWindow;
    if (this.ready && win) win.postMessage({ src: 'site', ...msg }, location.origin);
  }
}
