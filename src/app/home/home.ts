import { TPipe } from '../shared/i18n/t.pipe';
import {
  Component,
  DestroyRef,
  ElementRef,
  ViewChild,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { RevealDirective } from '../shared/reveal.directive';
import { CountUpDirective } from '../shared/count-up.directive';
import { ImgFallbackDirective } from '../shared/img-fallback.directive';
import { NavbarComponent } from '../shared/navbar/navbar';
import { FooterComponent } from '../shared/footer/footer';
import { WhatsappFabComponent } from '../shared/whatsapp-fab/whatsapp-fab';
import { DataService, DEFAULT_HOME, Project, REVIEWS_PER_VIEW, Service } from '../admin/services/data.service';
import { toSlug } from '../shared/slug';
import { isRealPhoto, photosFirst } from '../shared/project-media';
import { SpecCoverComponent } from '../shared/spec-cover/spec-cover';
import { JourneyComponent } from './journey/journey';
import { BookingService } from '../shared/booking/booking.service';
import { BUSINESS } from '../shared/site.config';
import { loadMotion, prefersReducedMotion } from '../shared/motion';
import { BlueprintComponent } from './blueprint/blueprint';
import { HouseTourComponent } from './house-tour/house-tour';
import { ProjectMapComponent } from './project-map/project-map';
import { initHomeMotion } from './home.motion';

/** How long each review stays put before the carousel advances. */
const REVIEW_INTERVAL_MS = 5000;

/** Idle time after a manual swipe before the carousel takes over again. */
const RESUME_AFTER_TOUCH_MS = 7000;

/** One-line taglines for the services list, keyed by service id. */
const TAGLINES: Record<number, string> = {
  1: 'Engineering manpower and staffing for construction projects.',
  2: 'Scheduled upkeep for homes, shops and offices.',
  3: 'Kitchens, bathrooms, extensions, full makeovers.',
  4: 'Leaks, rewiring, new points, DB upgrades.',
  5: 'Post-reno cleaning, gardens and outdoor works.',
  6: 'Install, service, gas top-up and repair.',
  7: 'Hand-crafted altars built to tradition.',
};

/**
 * Home page — 2026-12 redesign ("bold construction").
 *
 * Content that the admin manages (services, featured projects, reviews,
 * before/after pairs) still comes from DataService signals. All scroll-driven
 * animation lives in home.motion.ts and is loaded only in the browser; with
 * reduced motion it is skipped and every section shows its final state.
 */
@Component({
  selector: 'app-home',
  standalone: true,
  imports: [TPipe, 
    RouterLink, RevealDirective, CountUpDirective, ImgFallbackDirective,
    NavbarComponent, FooterComponent, WhatsappFabComponent,
    BlueprintComponent, HouseTourComponent, ProjectMapComponent, SpecCoverComponent, JourneyComponent,
  ],
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class HomeComponent {
  @ViewChild('reviewTrack') reviewTrackRef?: ElementRef<HTMLElement>;

  private data = inject(DataService);
  private destroyRef = inject(DestroyRef);
  private host = inject(ElementRef<HTMLElement>);

  readonly toSlug = toSlug;
  readonly isRealPhoto = isRealPhoto;
  readonly booking = inject(BookingService);
  readonly whatsapp = BUSINESS.whatsapp;

  readonly services = this.data.services;

  readonly featuredProjects = computed<Project[]>(() => {
    const projects = this.data.projects();
    // Photo projects first, so the big tile is never an empty-looking card.
    return photosFirst(this.data.home().featuredProjectIds
      .map((id) => projects.find((p) => p.id === id))
      .filter((p): p is Project => p !== undefined));
  });

  readonly testimonials    = computed(() => this.data.home().testimonials);
  /**
   * Before/after pairs from Admin → Home Page. Pairs built from stock pictures
   * aren't real jobs, so they're skipped; if nothing real is left, the real pair
   * that ships with the site is shown instead.
   */
  readonly transformations = computed(() => {
    const real = (list: typeof DEFAULT_HOME.transformations) =>
      list.filter((t) => isRealPhoto(t.beforeSrc) && isRealPhoto(t.afterSrc));
    const fromAdmin = real(this.data.home().transformations);
    return fromAdmin.length ? fromAdmin : real(DEFAULT_HOME.transformations);
  });

  /** Past one row of reviews there is something to scroll, so the carousel runs. */
  readonly reviewsScroll = computed(() => this.testimonials().length > REVIEWS_PER_VIEW);

  // ── Before / after ──
  readonly baIndex = signal(0);
  readonly baPos = signal(50);
  readonly currentTransformation = computed(() => {
    const list = this.transformations();
    return list[this.baIndex()] ?? list[0];
  });

  // Altar-band ornament geometry.
  readonly mandalaRings = [20, 32, 44, 56, 68, 80, 92];
  readonly mandalaPetals = Array.from({ length: 24 }, (_, i) => i * 15);
  readonly mandalaBeads = Array.from({ length: 12 }, (_, i) => i * 30);

  /** Suspends the review carousel while a visitor is reading or scrolling it. */
  private reviewsPaused = false;
  private resumeTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    afterNextRender(() => {
      this.startReviewCarousel();
      if (prefersReducedMotion()) return;
      let cleanup: (() => void) | undefined;
      let destroyed = false;
      this.destroyRef.onDestroy(() => { destroyed = true; cleanup?.(); });
      loadMotion().then((m) => {
        if (destroyed) return;
        cleanup = initHomeMotion(this.host.nativeElement as HTMLElement, m, {
          setBaPos: (v) => this.baPos.set(v),
        });
      }).catch((err) => {
        // Animations are an enhancement; the page is complete without them.
        console.error('[home] motion failed to start', err);
      });
    });
  }

  tagline(s: Service): string {
    return TAGLINES[s.id] ?? s.description.split('. ')[0];
  }

  onBa(e: Event): void {
    this.baPos.set(+(e.target as HTMLInputElement).value);
  }

  /** In-page jump that works with or without smooth scrolling. */
  jump(e: Event, id: string): void {
    const el = document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    el.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }

  // ── Client reviews carousel ──

  pauseReviews(): void {
    clearTimeout(this.resumeTimer);
    this.reviewsPaused = true;
  }

  resumeReviews(): void {
    clearTimeout(this.resumeTimer);
    this.reviewsPaused = false;
  }

  /**
   * Resumes after a grace period. Touch has no `mouseleave`, so a swipe would
   * otherwise pause the carousel for the rest of the visit.
   */
  deferResumeReviews(): void {
    clearTimeout(this.resumeTimer);
    this.resumeTimer = setTimeout(() => { this.reviewsPaused = false; }, RESUME_AFTER_TOUCH_MS);
  }

  /** Star string for a rating, e.g. 4 → "★★★★". */
  stars(rating: number): string {
    return '★'.repeat(Math.min(5, Math.max(1, rating)));
  }

  private startReviewCarousel(): void {
    if (prefersReducedMotion()) return;
    const timer = setInterval(() => this.advanceReviews(), REVIEW_INTERVAL_MS);
    this.destroyRef.onDestroy(() => {
      clearInterval(timer);
      clearTimeout(this.resumeTimer);
    });
  }

  private advanceReviews(): void {
    const track = this.reviewTrackRef?.nativeElement;
    if (!track || this.reviewsPaused || !this.reviewsScroll()) return;
    if (document.hidden) return;

    const card = track.firstElementChild as HTMLElement | null;
    if (!card) return;

    const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
    const atEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 4;

    track.scrollTo({
      left: atEnd ? 0 : track.scrollLeft + card.offsetWidth + gap,
      behavior: 'smooth',
    });
  }
}
