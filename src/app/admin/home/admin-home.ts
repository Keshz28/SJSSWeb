import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  DataService,
  MAX_FEATURED,
  MAX_TRANSFORMATIONS,
  Project,
  REVIEWS_PER_VIEW,
  Testimonial,
  Transformation,
} from '../services/data.service';
import { MediaInputComponent } from '../shared/media-input/media-input';

type PendingDelete = { kind: 'review' | 'transformation'; id: number };

/**
 * Curates the three home page sections that are not driven by the main content
 * lists: the featured project cards, the client reviews, and the before/after
 * sliders. Everything here writes straight through to the live site.
 */
@Component({
  selector: 'app-admin-home',
  standalone: true,
  imports: [CommonModule, FormsModule, MediaInputComponent],
  templateUrl: './admin-home.html',
  styleUrl: './admin-home.css'
})
export class AdminHomeComponent implements OnInit {
  private data = inject(DataService);

  readonly maxFeatured = MAX_FEATURED;
  readonly maxTransformations = MAX_TRANSFORMATIONS;
  readonly reviewsPerView = REVIEWS_PER_VIEW;

  readonly projects        = signal<Project[]>([]);
  readonly featuredIds     = signal<number[]>([]);
  readonly reviews         = signal<Testimonial[]>([]);
  readonly transformations = signal<Transformation[]>([]);

  /** Brief confirmation that a change reached storage. */
  readonly savedFlash = signal(false);
  private flashTimer?: ReturnType<typeof setTimeout>;

  readonly pendingDelete = signal<PendingDelete | null>(null);

  // ── Modals ──
  readonly showReviewModal = signal(false);
  readonly showTransformationModal = signal(false);
  readonly isEditing = signal(false);

  reviewForm: Omit<Testimonial, 'id'> & { id?: number } = emptyReview();
  transformationForm: Omit<Transformation, 'id'> & { id?: number } = emptyTransformation();

  readonly ratingOptions = [5, 4, 3, 2, 1];

  ngOnInit(): void {
    this.load();
  }

  private load(): void {
    const projects = this.data.getProjects();
    const home = this.data.getHome();

    this.projects.set(projects);
    // A project can be deleted after it was featured; drop the dangling id
    // rather than rendering an empty card slot.
    this.featuredIds.set(home.featuredProjectIds.filter(id => projects.some(p => p.id === id)));
    this.reviews.set(home.testimonials);
    this.transformations.set(home.transformations);
  }

  private flash(): void {
    this.savedFlash.set(true);
    clearTimeout(this.flashTimer);
    this.flashTimer = setTimeout(() => this.savedFlash.set(false), 1800);
  }

  // ── Featured projects ──

  readonly featuredRows = computed<(Project | undefined)[]>(() =>
    this.featuredIds().map(id => this.projects().find(p => p.id === id))
  );

  readonly canAddFeatured = computed(() =>
    this.featuredIds().length < MAX_FEATURED &&
    this.projects().some(p => !this.featuredIds().includes(p.id))
  );

  /** Projects offered in a slot's dropdown: unused ones, plus its own pick. */
  optionsFor(index: number): Project[] {
    const taken = this.featuredIds().filter((_, i) => i !== index);
    return this.projects().filter(p => !taken.includes(p.id));
  }

  private commitFeatured(ids: number[]): void {
    this.featuredIds.set(ids);
    this.data.saveFeaturedProjects(ids);
    this.flash();
  }

  setFeatured(index: number, id: number): void {
    const ids = [...this.featuredIds()];
    ids[index] = id;
    this.commitFeatured(ids);
  }

  addFeatured(): void {
    const next = this.projects().find(p => !this.featuredIds().includes(p.id));
    if (!next || this.featuredIds().length >= MAX_FEATURED) return;
    this.commitFeatured([...this.featuredIds(), next.id]);
  }

  removeFeatured(index: number): void {
    this.commitFeatured(this.featuredIds().filter((_, i) => i !== index));
  }

  moveFeatured(index: number, direction: -1 | 1): void {
    const ids = [...this.featuredIds()];
    const target = index + direction;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    this.commitFeatured(ids);
  }

  // ── Client reviews ──

  openAddReview(): void {
    this.reviewForm = emptyReview();
    this.isEditing.set(false);
    this.showReviewModal.set(true);
  }

  openEditReview(review: Testimonial): void {
    this.reviewForm = { ...review };
    this.isEditing.set(true);
    this.showReviewModal.set(true);
  }

  closeReviewModal(): void {
    this.showReviewModal.set(false);
  }

  saveReview(): void {
    const payload = {
      quote: this.reviewForm.quote.trim(),
      name: this.reviewForm.name.trim(),
      location: this.reviewForm.location.trim(),
      rating: Number(this.reviewForm.rating) || 5,
    };
    if (!payload.name || !payload.quote) return;

    if (this.isEditing() && this.reviewForm.id !== undefined) {
      this.data.updateTestimonial({ ...payload, id: this.reviewForm.id });
    } else {
      this.data.addTestimonial(payload);
    }

    this.load();
    this.closeReviewModal();
    this.flash();
  }

  moveReview(index: number, direction: -1 | 1): void {
    const list = [...this.reviews()];
    const target = index + direction;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    this.data.saveTestimonials(list);
    this.load();
    this.flash();
  }

  stars(rating: number): string {
    return '★'.repeat(Math.min(5, Math.max(1, rating)));
  }

  // ── Before & after ──

  openAddTransformation(): void {
    if (this.transformations().length >= MAX_TRANSFORMATIONS) return;
    this.transformationForm = emptyTransformation();
    this.isEditing.set(false);
    this.showTransformationModal.set(true);
  }

  openEditTransformation(item: Transformation): void {
    this.transformationForm = { ...item };
    this.isEditing.set(true);
    this.showTransformationModal.set(true);
  }

  closeTransformationModal(): void {
    this.showTransformationModal.set(false);
  }

  saveTransformation(): void {
    const payload = {
      caption: this.transformationForm.caption.trim(),
      beforeSrc: this.transformationForm.beforeSrc.trim(),
      afterSrc: this.transformationForm.afterSrc.trim(),
    };
    if (!payload.caption || !payload.beforeSrc || !payload.afterSrc) return;

    if (this.isEditing() && this.transformationForm.id !== undefined) {
      this.data.updateTransformation({ ...payload, id: this.transformationForm.id });
    } else {
      this.data.addTransformation(payload);
    }

    this.load();
    this.closeTransformationModal();
    this.flash();
  }

  // ── Deletion ──

  confirmDelete(kind: PendingDelete['kind'], id: number): void {
    this.pendingDelete.set({ kind, id });
  }

  cancelDelete(): void {
    this.pendingDelete.set(null);
  }

  doDelete(): void {
    const pending = this.pendingDelete();
    if (!pending) return;

    if (pending.kind === 'review') {
      this.data.deleteTestimonial(pending.id);
    } else {
      this.data.deleteTransformation(pending.id);
    }

    this.pendingDelete.set(null);
    this.load();
    this.flash();
  }
}

function emptyReview(): Omit<Testimonial, 'id'> {
  return { quote: '', name: '', location: '', rating: 5 };
}

function emptyTransformation(): Omit<Transformation, 'id'> {
  return { caption: '', beforeSrc: '', afterSrc: '' };
}
