import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export type IconName =
  | 'hard-hat'
  | 'users'
  | 'award'
  | 'clipboard-check'
  | 'phone'
  | 'ruler'
  | 'hammer'
  | 'check-circle'
  | 'message-circle'
  | 'map-pin'
  | 'mail'
  | 'smartphone'
  | 'music'
  | 'instagram'
  | 'target'
  | 'flag'
  | 'home'
  | 'calendar'
  | 'chevron-down'
  | 'chevron-left'
  | 'chevron-right'
  | 'close'
  | 'arrow-right'
  | 'plus';

/**
 * Inline SVG icon set.
 *
 * Replaces the emoji that were previously used as UI icons — those are
 * announced literally by screen readers ("building construction emoji") and
 * render inconsistently across Android, Windows and iOS.
 *
 * Icons are decorative by default (aria-hidden). When an icon is the only
 * content of a control, put an aria-label on the control itself.
 */
@Component({
  selector: 'app-icon',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [`
    /* Sits on the text baseline so icon-plus-label reads level inside
       inline-block buttons without needing flex on every caller. */
    :host { display: inline-flex; line-height: 0; vertical-align: -0.18em; }
    svg { display: block; }
  `],
  template: `
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      [attr.stroke-width]="strokeWidth()"
      stroke-linecap="round"
      stroke-linejoin="round"
      [attr.width]="size()"
      [attr.height]="size()"
      aria-hidden="true"
      focusable="false">
      @switch (name()) {
        @case ('hard-hat') {
          <path d="M3.5 17h17" />
          <path d="M6 17v-2.5a6 6 0 0 1 12 0V17" />
          <path d="M10 8.8V5.5a2 2 0 0 1 4 0v3.3" />
        }
        @case ('users') {
          <circle cx="9" cy="8" r="3.2" />
          <path d="M3 20v-1.2A5.2 5.2 0 0 1 8.2 13.6h1.6A5.2 5.2 0 0 1 15 18.8V20" />
          <path d="M16.5 5.3a3.2 3.2 0 0 1 0 6" />
          <path d="M17.5 13.8A5.2 5.2 0 0 1 21 18.8V20" />
        }
        @case ('award') {
          <circle cx="12" cy="9" r="5.2" />
          <path d="M8.8 13.4 7.4 21l4.6-2.6L16.6 21l-1.4-7.6" />
        }
        @case ('clipboard-check') {
          <rect x="5.5" y="4.5" width="13" height="16" rx="2" />
          <path d="M9 4.5V3.6a1.1 1.1 0 0 1 1.1-1.1h3.8A1.1 1.1 0 0 1 15 3.6v.9" />
          <path d="m9.4 12.6 2 2 3.4-3.6" />
        }
        @case ('phone') {
          <path d="M6.6 3h2.9l1.5 3.9-2 1.5a12.2 12.2 0 0 0 5.6 5.6l1.5-2 3.9 1.5v2.9a2 2 0 0 1-2.2 2A16.6 16.6 0 0 1 4.6 5.2 2 2 0 0 1 6.6 3z" />
        }
        @case ('ruler') {
          <rect x="2.5" y="8.5" width="19" height="7" rx="1.5" />
          <path d="M7 8.5v3M11 8.5v4M15 8.5v3M19 8.5v4" />
        }
        @case ('hammer') {
          <path d="M14.4 3.4 21 10l-2.4 2.4-6.6-6.6z" />
          <path d="m11.2 7.2-7.4 7.4a1.9 1.9 0 0 0 0 2.7l1.1 1.1a1.9 1.9 0 0 0 2.7 0l7.4-7.4" />
        }
        @case ('check-circle') {
          <circle cx="12" cy="12" r="9" />
          <path d="m8 12 2.8 2.8L16 9.4" />
        }
        @case ('message-circle') {
          <path d="M20.8 11.6a8.4 8.4 0 0 1-12.5 7.3L3.2 20.6l1.7-5.1A8.4 8.4 0 1 1 20.8 11.6z" />
        }
        @case ('map-pin') {
          <path d="M12 21.2s7-6.3 7-11a7 7 0 1 0-14 0c0 4.7 7 11 7 11z" />
          <circle cx="12" cy="10.1" r="2.5" />
        }
        @case ('mail') {
          <rect x="2.5" y="5" width="19" height="14" rx="2" />
          <path d="m3.2 7.1 8.8 5.9 8.8-5.9" />
        }
        @case ('smartphone') {
          <rect x="7" y="2.5" width="10" height="19" rx="2.2" />
          <path d="M10.8 18.4h2.4" />
        }
        @case ('music') {
          <circle cx="7.5" cy="17.5" r="3" />
          <path d="M10.5 17.5V5.2L19 7.4" />
          <path d="M10.5 10.4 19 12.6" />
        }
        @case ('instagram') {
          <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17" cy="7" r="1.1" fill="currentColor" stroke="none" />
        }
        @case ('target') {
          <circle cx="12" cy="12" r="8.5" />
          <circle cx="12" cy="12" r="4.5" />
          <circle cx="12" cy="12" r="1.1" fill="currentColor" stroke="none" />
        }
        @case ('flag') {
          <path d="M5.5 21V3.6" />
          <path d="M5.5 4.6h11.8l-2.4 4.1 2.4 4.1H5.5" />
        }
        @case ('home') {
          <path d="M3.8 11.4 12 4.2l8.2 7.2" />
          <path d="M6 10.2V20h12v-9.8" />
        }
        @case ('calendar') {
          <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
          <path d="M3.5 10h17M8 3.2v3.6M16 3.2v3.6" />
        }
        @case ('chevron-down')  { <path d="m6 9.5 6 6 6-6" /> }
        @case ('chevron-left')  { <path d="m15 4.8-7.2 7.2L15 19.2" /> }
        @case ('chevron-right') { <path d="m9 4.8 7.2 7.2L9 19.2" /> }
        @case ('close')         { <path d="M6 6 18 18M18 6 6 18" /> }
        @case ('arrow-right')   { <path d="M4 12h14.5" /><path d="m13 6.2 6.3 5.8-6.3 5.8" /> }
        @case ('plus')          { <path d="M12 5v14M5 12h14" /> }
      }
    </svg>
  `,
})
export class IconComponent {
  readonly name = input.required<IconName>();
  /** Rendered pixel size; the icon scales on a 24×24 grid. */
  readonly size = input(24);
  readonly strokeWidth = input(2);
}
