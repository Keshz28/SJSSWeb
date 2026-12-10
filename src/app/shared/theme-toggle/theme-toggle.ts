import { Component, inject } from '@angular/core';
import { ThemeService } from '../theme.service';

/** The sunrise / sunset switch: the sun sinks below the horizon and stars come out. */
@Component({
  selector: 'app-theme-toggle',
  standalone: true,
  template: `
    <button type="button" class="sun-toggle" (click)="toggle($event)"
            [attr.aria-label]="theme.theme() === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'"
            [attr.aria-pressed]="theme.theme() === 'dark'"
            title="Sunrise / sunset">
      <svg viewBox="0 0 64 36" aria-hidden="true">
        <g class="stars"><circle cx="10" cy="8" r="1"/><circle cx="22" cy="5" r=".8"/><circle cx="50" cy="7" r="1"/><circle cx="56" cy="14" r=".7"/><circle cx="40" cy="4" r=".7"/></g>
        <g class="sun"><circle cx="32" cy="20" r="7"/>
          <g class="rays"><path d="M32 8v-4M32 36v-4M20 20h-4M48 20h-4M23.5 11.5l-2.8-2.8M43.3 31.3l-2.8-2.8M40.5 11.5l2.8-2.8M20.7 31.3l2.8-2.8"/></g>
        </g>
        <rect class="ground" x="0" y="24" width="64" height="12"/>
        <path class="horizon" d="M2 24h60"/>
      </svg>
    </button>
  `,
  styles: [`
    :host { display: inline-flex; }
    .sun-toggle { width: 66px; height: 40px; padding: 0; border: 1px solid var(--line); cursor: pointer; overflow: hidden;
      background: linear-gradient(#FFD98A, #F6B45A); transition: background .6s; flex-shrink: 0; }
    :host-context([data-theme="dark"]) .sun-toggle { background: linear-gradient(#0B1230, #26305A); }
    svg { width: 100%; height: 100%; display: block; }
    .sun { transition: transform .8s var(--ease-out-x); fill: #FFF3C4; }
    .rays path { stroke: #FFF3C4; stroke-width: 2; stroke-linecap: round; transform-origin: 32px 20px; transition: transform .8s var(--ease-out-x); }
    :host-context([data-theme="dark"]) .sun { transform: translateY(16px); }
    :host-context([data-theme="dark"]) .rays path { transform: rotate(90deg) scale(.4); }
    .ground { fill: #8A6526; transition: fill .6s; }
    :host-context([data-theme="dark"]) .ground { fill: #1A1A16; }
    .horizon { stroke: #111; stroke-width: 1.5; }
    .stars circle { fill: #FFF; opacity: 0; transition: opacity .6s .3s; }
    :host-context([data-theme="dark"]) .stars circle { opacity: 1; }
    @media (max-width: 560px) { .sun-toggle { width: 58px; height: 36px; } }
  `],
})
export class ThemeToggleComponent {
  readonly theme = inject(ThemeService);

  toggle(e: MouseEvent): void {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    this.theme.toggle({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
  }
}
