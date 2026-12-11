import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

interface Room { x: number; y: number; w: number; h: number; }

/**
 * Blueprint-style stand-in for a project that has no site photo yet.
 *
 * Each project gets its own simple floor plan, generated from its id, so a grid
 * of photo-less projects still looks varied and on-brand rather than broken.
 * It fills its parent, so drop it wherever an <img> cover would go.
 */
@Component({
  selector: 'app-plan-cover',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <pattern [attr.id]="gridId()" width="20" height="20" patternUnits="userSpaceOnUse">
          <path d="M20 0H0V20" class="grid" />
        </pattern>
      </defs>
      <rect width="400" height="300" [attr.fill]="'url(#' + gridId() + ')'" />
      <g transform="translate(110 46)">
        <rect class="outer" width="180" height="150" />
        @for (r of rooms(); track $index) {
          <rect class="room" [attr.x]="r.x" [attr.y]="r.y" [attr.width]="r.w" [attr.height]="r.h" />
        }
        <line class="dim" x1="0" y1="-12" x2="180" y2="-12" />
        <line class="dim" x1="-12" y1="0" x2="-12" y2="150" />
      </g>
    </svg>
    <span class="stamp">Site photos coming soon</span>
  `,
  styles: [`
    :host { position: absolute; inset: 0; display: block; overflow: hidden; background: var(--bg-alt); }
    svg { width: 100%; height: 100%; display: block; }
    .grid { fill: none; stroke: var(--grid); stroke-width: 1; }
    .outer { fill: var(--plan-fill); stroke: var(--plan); stroke-width: 2.5; }
    .room { fill: none; stroke: var(--plan); stroke-width: 1.2; }
    .dim { stroke: var(--plan-accent); stroke-width: 1; stroke-dasharray: 3 3; }
    .stamp {
      position: absolute; right: 12px; top: 12px; padding: 5px 9px; white-space: nowrap;
      border: 1px solid var(--plan); background: color-mix(in srgb, var(--bg) 80%, transparent);
      font: 500 11px/1.2 var(--font-mono); letter-spacing: .04em; text-transform: uppercase; color: var(--plan);
    }
  `],
})
export class PlanCoverComponent {
  /** Any stable number (the project id) so the same project always gets the same plan. */
  readonly seed = input<number>(1);
  readonly category = input<string | undefined>('');

  readonly gridId = computed(() => `plan-grid-${this.seed()}`);

  /** Split the 180x150 footprint into rooms with a tiny seeded random generator. */
  readonly rooms = computed<Room[]>(() => {
    let s = (this.seed() * 9301 + 49297) % 233280;
    const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
    const split = (r: Room, depth: number): Room[] => {
      if (depth === 0 || (r.w < 60 && r.h < 60)) return [r];
      const vertical = r.w >= r.h;
      const t = 0.35 + rnd() * 0.3;
      if (vertical) {
        const w1 = Math.round(r.w * t);
        return [...split({ ...r, w: w1 }, depth - 1), ...split({ ...r, x: r.x + w1, w: r.w - w1 }, depth - 1)];
      }
      const h1 = Math.round(r.h * t);
      return [...split({ ...r, h: h1 }, depth - 1), ...split({ ...r, y: r.y + h1, h: r.h - h1 }, depth - 1)];
    };
    return split({ x: 0, y: 0, w: 180, h: 150 }, 3);
  });
}
