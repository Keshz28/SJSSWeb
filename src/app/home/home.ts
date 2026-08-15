import {
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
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
import { IconComponent } from '../shared/icon';
import { NavbarComponent } from '../shared/navbar/navbar';
import { FooterComponent } from '../shared/footer/footer';
import { WhatsappFabComponent } from '../shared/whatsapp-fab/whatsapp-fab';
import { BeforeAfterComponent } from '../shared/before-after/before-after';
import { DataService, Project, REVIEWS_PER_VIEW } from '../admin/services/data.service';
import { toSlug } from '../shared/slug';

/**
 * Still frame shown before/instead of the hero video: while the clip buffers,
 * on reduced-motion or metered connections, and in the prerendered HTML — so
 * it is the page's LCP element and is preloaded from index.html.
 *
 * It is lifted from the opening second of TableWork.mp4 (the first clip in
 * `videos` below), so the still and the video that replaces it are visually
 * continuous rather than a jarring cut.
 */
const HERO_POSTER = '/assets/Images/main/hero-video-poster.jpg';

/** How long each review stays put before the carousel advances. */
const REVIEW_INTERVAL_MS = 5000;

/** Idle time after a manual swipe before the carousel takes over again. */
const RESUME_AFTER_TOUCH_MS = 7000;

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [RouterLink, RevealDirective, CountUpDirective, ImgFallbackDirective, IconComponent, NavbarComponent, FooterComponent, WhatsappFabComponent, BeforeAfterComponent],
  templateUrl: './home.html',
  styleUrl: './home.css'
})
export class HomeComponent {
  @ViewChild('heroVideo') heroVideoRef?: ElementRef<HTMLVideoElement>;
  @ViewChild('reviewTrack') reviewTrackRef?: ElementRef<HTMLElement>;

  private data = inject(DataService);
  private destroyRef = inject(DestroyRef);

  readonly heroPoster = HERO_POSTER;
  readonly toSlug = toSlug;

  videos = [
    '/assets/Videos/Landing_Page/TableWork.mp4',
    '/assets/Videos/Landing_Page/PaintMixing.mp4',
    '/assets/Videos/Landing_Page/WallPainting.mp4',
    '/assets/Videos/Landing_Page/Cupboard.mp4',
  ];

  currentVideoIndex = 0;
  isScrolled = false;

  /**
   * Curated home page content. All three come from Admin → Home Page, and are
   * signals so a late Firestore sync repaints without a zone.
   */
  readonly featuredProjects = computed<Project[]>(() => {
    const projects = this.data.projects();
    return this.data.home().featuredProjectIds
      .map((id) => projects.find((p) => p.id === id))
      .filter((p): p is Project => p !== undefined);
  });

  readonly testimonials     = computed(() => this.data.home().testimonials);
  readonly transformations  = computed(() => this.data.home().transformations);

  /** Past one row of reviews there is something to scroll, so the carousel runs. */
  readonly reviewsScroll = computed(() => this.testimonials().length > REVIEWS_PER_VIEW);

  /**
   * The hero video is multi-megabyte, so it is opt-in: visitors on a metered or
   * slow connection — or who prefer reduced motion — get the poster image only.
   */
  readonly videoEnabled = signal(false);

  /** Suspends the review carousel while a visitor is reading or scrolling it. */
  private reviewsPaused = false;
  private resumeTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    afterNextRender(() => {
      this.videoEnabled.set(this.shouldPlayVideo());
      this.startReviewCarousel();
    });
  }

  get currentVideoUrl(): string {
    return this.videos[this.currentVideoIndex];
  }

  private shouldPlayVideo(): boolean {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;

    const connection = (navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string };
    }).connection;

    if (connection?.saveData) return false;
    if (connection?.effectiveType && ['slow-2g', '2g', '3g'].includes(connection.effectiveType)) {
      return false;
    }

    return true;
  }

  @HostListener('window:scroll')
  onWindowScroll(): void {
    if (!this.isScrolled && window.scrollY >= window.innerHeight - 80) {
      this.isScrolled = true;
    }
  }

  /**
   * Belt and braces alongside the `autoplay` attribute: Safari and some mobile
   * browsers ignore autoplay on an element inserted after load, so kick it off
   * once there are frames to show. A rejected promise just means the browser
   * declined — the poster stays up, which is the correct fallback.
   */
  playHero(): void {
    const video = this.heroVideoRef?.nativeElement;
    video?.play().catch(() => {});
  }

  onVideoEnded(): void {
    this.currentVideoIndex = (this.currentVideoIndex + 1) % this.videos.length;
    const video = this.heroVideoRef?.nativeElement;
    if (video) {
      video.src = this.videos[this.currentVideoIndex];
      video.load();
      video.play().catch(() => {});
    }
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

  /**
   * Advances the reviews on a timer. The ticker is always armed — whether it
   * does anything is decided per tick, because the review count can grow when
   * Firestore data lands after first paint.
   */
  private startReviewCarousel(): void {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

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
