import { TPipe } from '../../shared/i18n/t.pipe';
import { Component, DestroyRef, ElementRef, afterNextRender, inject, signal } from '@angular/core';
import { BUSINESS } from '../../shared/site.config';
import { BookingService } from '../../shared/booking/booking.service';

interface Stage { tag: string; title: string; text: string; images: string[]; plan?: boolean; }

const J = '/assets/Images/projects/journey/';
const P = '/assets/Images/projects/';

/** One Sari Alamanda job, told in five steps. Frames come from our own site videos. */
const STAGES: Stage[] = [
  { tag: 'Day one', title: 'The bare unit',
    text: 'A standard Sari Alamanda terrace as the developer hands it over: a bare concrete porch, plain tiles, no ceiling work and no kitchen.',
    images: [J + 'bare-front.jpg', J + 'bare-living.jpg'] },
  { tag: 'Planning', title: 'Measure, plan, agree',
    text: 'A free site visit first. We measure every room, draw the layout, and agree the finishes and the quotation with you before any work starts.',
    images: [], plan: true },
  { tag: 'The works', title: 'Ceilings, wiring, wet works',
    text: 'Plaster ceiling frames and boards go up with new lighting points, and the kitchen base is built in stone. Floors stay covered while we work.',
    images: [J + 'ceiling-boards.jpg', J + 'kitchen-stone.jpg'] },
  { tag: 'Finishing', title: 'Tiles, cabinets, lights',
    text: 'Cove lighting in the new ceilings, aluminium kitchen cabinets with a stone-look top, and fresh tiling where it is needed.',
    images: [J + 'dining-done.jpg', J + 'kitchen-cabinets.jpg'] },
  { tag: 'Handover', title: 'Keys back to the family',
    text: 'We walk through every room together before handing back the keys. Then it is simply home.',
    images: [P + 'alamanda-living.jpg', P + 'alamanda-porch.jpg'] },
];

/**
 * "Renovation journey": a scroll story of one real job.
 *
 * Desktop: the photo panel is sticky and cross-fades as each stage's text
 * scrolls through the middle of the screen (IntersectionObserver, no pinning,
 * so it plays nicely with Lenis and the GSAP pins elsewhere on the page).
 * Phones: each stage carries its own photos inline.
 */
@Component({
  selector: 'app-journey',
  standalone: true,
  imports: [TPipe],
  templateUrl: './journey.html',
  styleUrl: './journey.css',
})
export class JourneyComponent {
  private host = inject(ElementRef<HTMLElement>);
  private destroyRef = inject(DestroyRef);

  readonly booking = inject(BookingService);
  readonly stages = STAGES;
  readonly active = signal(0);
  readonly cta = `${BUSINESS.whatsapp}?text=${encodeURIComponent('Hi SJ Sunrise! I saw the Sari Alamanda renovation on your website. Can I book a free site visit?')}`;

  constructor() {
    afterNextRender(() => {
      const steps = (this.host.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('.step');
      const io = new IntersectionObserver((entries) => {
        for (const e of entries) if (e.isIntersecting) this.active.set(Number(e.target.getAttribute('data-i')));
      }, { rootMargin: '-45% 0px -45% 0px' });
      steps.forEach((s) => io.observe(s));
      this.destroyRef.onDestroy(() => io.disconnect());
    });
  }

  pad(i: number): string { return String(i + 1).padStart(2, '0'); }
}
