import { TPipe } from '../../shared/i18n/t.pipe';
import { Component, DestroyRef, ElementRef, ViewEncapsulation, afterNextRender, inject, signal, viewChild } from '@angular/core';
import type * as Leaflet from 'leaflet';
import { PROJECT_AREAS } from '../../shared/site.config';

/**
 * "Where we've built" map: one pin per area, with a count. Leaflet is imported
 * lazily when the section nears the viewport. Tiles are OpenStreetMap, tinted
 * by CSS to suit each theme. Unencapsulated because Leaflet injects its own DOM.
 */
@Component({
  selector: 'app-project-map',
  standalone: true,
  imports: [TPipe],
  encapsulation: ViewEncapsulation.None,
  templateUrl: './project-map.html',
  styleUrl: './project-map.css',
})
export class ProjectMapComponent {
  private host = inject(ElementRef<HTMLElement>);
  private destroyRef = inject(DestroyRef);
  private mapEl = viewChild<ElementRef<HTMLElement>>('map');

  readonly areas = PROJECT_AREAS;
  readonly active = signal<number | null>(null);

  private map?: Leaflet.Map;
  private markers: Leaflet.Marker[] = [];

  constructor() {
    afterNextRender(() => {
      const io = new IntersectionObserver(([e]) => {
        if (e.isIntersecting) { io.disconnect(); void this.init(); }
      }, { rootMargin: '60% 0px' });
      io.observe(this.host.nativeElement as HTMLElement);
      this.destroyRef.onDestroy(() => { io.disconnect(); this.map?.remove(); });
    });
  }

  private async init(): Promise<void> {
    const el = this.mapEl()?.nativeElement;
    if (!el || this.map) return;
    const L = (await import('leaflet')).default;
    // On touch screens a one-finger drag must scroll the page, not pan the map;
    // the area list and the +/- buttons still move it.
    const touch = window.matchMedia('(pointer: coarse)').matches;
    const map = L.map(el, { scrollWheelZoom: false, dragging: !touch });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);
    this.markers = this.areas.map((a, i) => {
      const icon = L.divIcon({
        className: 'sjmap-icon',
        html: `<div class="sjmap-pin${a.hq ? ' is-hq' : ''}">${a.label}</div>`,
        iconSize: [54, 54], iconAnchor: [a.side === 'left' ? 54 : a.side === 'right' ? 0 : 27, 27],
      });
      const m = L.marker([a.lat, a.lng], { icon, title: `${a.name}, ${a.locality}` })
        .addTo(map)
        .bindPopup(`<b>${a.name}</b>, ${a.locality}<br>${a.note}`);
      m.on('click', () => this.active.set(i));
      return m;
    });
    map.fitBounds(L.latLngBounds(this.areas.map((a) => [a.lat, a.lng] as [number, number])).pad(0.25));
    this.map = map;
  }

  select(i: number): void {
    this.active.set(i);
    const a = this.areas[i];
    if (!this.map) return;
    this.map.flyTo([a.lat, a.lng], 14, { duration: 1.6 });
    this.markers[i]?.openPopup();
  }
}
