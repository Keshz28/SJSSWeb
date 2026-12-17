import { Component, inject } from '@angular/core';
import { LangService } from './lang.service';

/** EN | BM switch in the navbar. */
@Component({
  selector: 'app-lang-toggle',
  standalone: true,
  template: `
    <div class="lang" role="group" aria-label="Language / Bahasa">
      <button type="button" [attr.aria-pressed]="l.lang() === 'en'" (click)="l.set('en')" lang="en" title="English">EN</button>
      <button type="button" [attr.aria-pressed]="l.lang() === 'ms'" (click)="l.set('ms')" lang="ms" title="Bahasa Malaysia">BM</button>
    </div>
  `,
  styles: [`
    :host { display: inline-flex; }
    .lang { display: inline-flex; height: 40px; border: 1px solid var(--line); }
    button {
      min-width: 40px; padding: 0 9px; border: 0; cursor: pointer; background: transparent; color: var(--ink-muted);
      font: 700 12px var(--font-mono); letter-spacing: .06em; transition: background .2s, color .2s;
    }
    button + button { border-left: 1px solid var(--line); }
    button[aria-pressed="true"] { background: var(--ink); color: var(--bg); }
    @media (hover: hover) { button[aria-pressed="false"]:hover { color: var(--ink); } }
    @media (max-width: 560px) { .lang { height: 36px; } button { min-width: 30px; padding: 0 5px; font-size: 11px; } }
  `],
})
export class LangToggleComponent {
  readonly l = inject(LangService);
}
