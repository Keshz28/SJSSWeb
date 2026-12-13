import { LangService } from '../../shared/i18n/lang.service';
import { TPipe } from '../../shared/i18n/t.pipe';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs/operators';
import { DataService } from '../../admin/services/data.service';
import { ImgFallbackDirective } from '../../shared/img-fallback.directive';
import { IconComponent } from '../../shared/icon';
import { NavbarComponent } from '../../shared/navbar/navbar';
import { FooterComponent } from '../../shared/footer/footer';
import { WhatsappFabComponent } from '../../shared/whatsapp-fab/whatsapp-fab';
import { SeoService } from '../../shared/seo.service';
import { findBySlug, toSlug } from '../../shared/slug';
import { isRealPhoto, photosFirst } from '../../shared/project-media';
import { SpecCoverComponent } from '../../shared/spec-cover/spec-cover';
import { BUSINESS } from '../../shared/site.config';

/** Horizontal distance that separates a swipe from a tap. */
const SWIPE_THRESHOLD = 50;

/**
 * Shareable, indexable page for one project.
 *
 * Projects were previously only viewable in a modal, which meant no URL, no
 * way to send someone a specific job, and nothing for search engines to rank.
 */
@Component({
  selector: 'app-project-detail',
  standalone: true,
  imports: [TPipe, 
    RouterLink,
    ImgFallbackDirective,
    IconComponent,
    NavbarComponent,
    FooterComponent,
    WhatsappFabComponent,
    SpecCoverComponent,
  ],
  templateUrl: './project-detail.html',
  styleUrl: './project-detail.css',
})
export class ProjectDetailComponent {
  private i18n = inject(LangService);
  private route = inject(ActivatedRoute);
  private data = inject(DataService);
  private seo = inject(SeoService);

  readonly whatsapp = BUSINESS.whatsapp;
  readonly toSlug = toSlug;
  readonly isRealPhoto = isRealPhoto;

  private slug = toSignal(this.route.paramMap.pipe(map((p) => p.get('slug') ?? '')), {
    initialValue: '',
  });

  readonly project = computed(() => {
    const p = findBySlug(this.data.projects(), this.slug());
    // Stock pictures aren't this job, so they don't belong in its gallery.
    return p && { ...p, gallery: p.gallery.filter((g) => g.type === 'video' || isRealPhoto(g.url)) };
  });

  /** Other work to look at, so a detail page is never a dead end. */
  readonly related = computed(() => {
    const current = this.project();
    if (!current) return [];
    const others = this.data
      .projects()
      .filter((p) => p.id !== current.id && p.category === current.category);
    return photosFirst(others).slice(0, 3);
  });

  readonly currentSlideIndex = signal(0);

  readonly currentSlide = computed(() => {
    const gallery = this.project()?.gallery ?? [];
    return gallery[this.currentSlideIndex()] ?? null;
  });

  private swipeStartX = 0;

  constructor() {
    // Title and description follow the resolved project rather than the route,
    // and re-run if content arrives from Firestore after first paint.
    effect(() => {
      const project = this.project();
      if (!project) return;
      this.seo.set({
        title: `${project.title} | SJ Sunrise Services`,
        description: project.description,
        image: project.thumb,
      });
    });
  }

  goToSlide(index: number): void {
    this.currentSlideIndex.set(index);
  }

  nextSlide(): void {
    const total = this.project()?.gallery.length ?? 0;
    if (total === 0) return;
    this.currentSlideIndex.update((i) => (i + 1) % total);
  }

  prevSlide(): void {
    const total = this.project()?.gallery.length ?? 0;
    if (total === 0) return;
    this.currentSlideIndex.update((i) => (i - 1 + total) % total);
  }

  onGalleryKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      this.nextSlide();
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      this.prevSlide();
    }
  }

  onTouchStart(event: TouchEvent): void {
    this.swipeStartX = event.changedTouches[0].clientX;
  }

  onTouchEnd(event: TouchEvent): void {
    const delta = event.changedTouches[0].clientX - this.swipeStartX;
    if (Math.abs(delta) < SWIPE_THRESHOLD) return;
    if (delta < 0) this.nextSlide();
    else this.prevSlide();
  }

  quoteLink(): string {
    const title = this.project()?.title ?? '';
    const text = encodeURIComponent(
      this.i18n.t('Hi SJ Sunrise Services! I saw the "{p}" project on your website and would like a quote for something similar.', { p: title })
    );
    return `${this.whatsapp}?text=${text}`;
  }
}
