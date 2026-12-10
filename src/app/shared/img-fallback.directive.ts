import { Directive, ElementRef, HostListener, Input, OnInit, inject } from '@angular/core';

/**
 * Guarantees an <img> never renders as a broken-image icon.
 *
 * Applies an inline SVG placeholder when the source is empty or fails to load.
 * Pass a name via `appImgFallback` to get an initials avatar instead of the
 * generic photo placeholder:
 *
 *   <img [src]="member.thumb" appImgFallback="Surase Rajagopal">
 */
@Directive({
  selector: 'img[appImgFallback]',
  standalone: true,
})
export class ImgFallbackDirective implements OnInit {
  private el = inject<ElementRef<HTMLImageElement>>(ElementRef);

  /** Optional name — renders an initials avatar rather than a photo placeholder. */
  @Input('appImgFallback') fallbackName = '';

  private applied = false;

  ngOnInit(): void {
    const src = this.el.nativeElement.getAttribute('src');
    if (!src || src.trim() === '') this.applyFallback();
  }

  @HostListener('error')
  onError(): void {
    this.applyFallback();
  }

  private applyFallback(): void {
    if (this.applied) return;
    this.applied = true;

    const img = this.el.nativeElement;
    img.src = this.fallbackName ? initialsAvatar(this.fallbackName) : PHOTO_PLACEHOLDER;
    img.classList.add('img-fallback');

    if (!img.getAttribute('alt')) {
      img.setAttribute('alt', this.fallbackName || 'Image unavailable');
    }
  }
}

/** Extracts up to two initials, skipping honorifics like "Mr." / "Ms.". */
function initials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((p) => !/^(mr|mrs|ms|dr|ir|en|puan|encik)\.?$/i.test(p));

  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
}

function initialsAvatar(name: string): string {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" role="img">` +
    `<rect width="96" height="96" rx="48" fill="#C8A84A"/>` +
    `<text x="48" y="62" text-anchor="middle" fill="#1C1C1C" ` +
    `font-family="Montserrat, Segoe UI, sans-serif" font-size="34" font-weight="700">` +
    `${initials(name)}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

const PHOTO_PLACEHOLDER = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" role="img">` +
    `<rect width="400" height="300" fill="#F1EDE1"/>` +
    `<g fill="#C8A84A" opacity="0.5">` +
    `<circle cx="163" cy="120" r="18"/>` +
    `<path d="M104 214l58-64 40 44 34-32 66 52z"/>` +
    `</g>` +
    `<rect x="0.5" y="0.5" width="399" height="299" fill="none" stroke="#DDD5BE"/>` +
    `</svg>`
)}`;
