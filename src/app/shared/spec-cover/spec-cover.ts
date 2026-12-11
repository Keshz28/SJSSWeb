import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { illustrationFor } from '../project-media';

interface SpecProject { id: number; thumb?: string; category?: string; description?: string; gallery?: { type: string }[]; }

/**
 * Cover for a project that has no site photo yet. Residential jobs get a labelled
 * 3D illustration of the Vincent House model; the rest get a dark "project datasheet"
 * with the project number, a short description and how many site videos it has.
 * It is meant to look deliberate, not like a missing picture. It fills its
 * parent, so drop it wherever an <img> cover would go. The description only
 * shows when the card is big enough to hold it (container query).
 */
@Component({
  selector: 'app-spec-cover',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (illustration(); as src) {
      <img class="illus" [src]="src" alt="" loading="lazy" decoding="async">
      <span class="illus-tag">3D illustration</span>
    } @else {
    <span class="num" aria-hidden="true">{{ num() }}</span>
    }
    @if (videos()) {
      <span class="chip"><span aria-hidden="true">▶</span> {{ videos() }} site video{{ videos() === 1 ? '' : 's' }}</span>
    }
    @if (project().description && !illustration()) { <p class="desc">{{ project().description }}</p> }
  `,
  styles: `
    :host {
      position: absolute; inset: 0; overflow: hidden; container-type: size;
      background:
        linear-gradient(rgba(201,162,74,.09) 1px, transparent 1px) 0 0 / 28px 28px,
        linear-gradient(90deg, rgba(201,162,74,.09) 1px, transparent 1px) 0 0 / 28px 28px,
        radial-gradient(120% 90% at 85% 15%, #2a241b 0%, #141210 70%);
      color: #f3ede2;
    }
    .illus { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; transition: transform .9s var(--ease-out-x, ease); }
    :host-context(a:hover) .illus { transform: scale(1.06); }
    .illus-tag {
      position: absolute; bottom: 14px; right: 14px; z-index: 2; padding: 5px 9px;
      background: rgba(20,18,16,.72); color: #f3ede2; backdrop-filter: blur(4px);
      font: 600 10px var(--font-mono); text-transform: uppercase; letter-spacing: .08em;
    }
    .chip { z-index: 1; background: rgba(20,18,16,.55); }
    .num {
      position: absolute; right: -0.04em; bottom: -0.18em; line-height: 1;
      font: 900 min(62cqh, 46cqw) var(--font-display); font-stretch: 85%;
      color: transparent; -webkit-text-stroke: 2px rgba(201,162,74,.6); letter-spacing: -.02em;
    }
    .chip {
      position: absolute; top: 16px; right: 16px; padding: 6px 10px;
      border: 1px solid rgba(201,162,74,.7); color: #e8c86a;
      font: 600 11px var(--font-mono); text-transform: uppercase; letter-spacing: .06em;
    }
    .desc {
      position: absolute; left: 24px; top: 64px; max-width: min(34ch, 62cqw); margin: 0;
      font-size: 15px; line-height: 1.5; color: rgba(243,237,226,.72);
      display: none;
    }
    @container (min-width: 380px) and (min-height: 340px) { .desc { display: block; font-size: 17px; } }
  `,
})
export class SpecCoverComponent {
  readonly project = input.required<SpecProject>();
  readonly illustration = computed(() => illustrationFor(this.project()));
  readonly num = computed(() => String(this.project().id).padStart(2, '0'));
  readonly videos = computed(() => (this.project().gallery ?? []).filter((g) => g.type === 'video').length);
}
