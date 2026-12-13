import { LangService } from '../../shared/i18n/lang.service';
import { TPipe } from '../../shared/i18n/t.pipe';
import { BookingService } from '../../shared/booking/booking.service';
import { Component, computed, effect, inject } from '@angular/core';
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
import { BUSINESS } from '../../shared/site.config';

/**
 * Shareable, indexable page for one service.
 *
 * Seven services previously lived behind a modal with no URL — seven pages of
 * long-tail search ("temple altar contractor puchong") that could not rank.
 */
@Component({
  selector: 'app-service-detail',
  standalone: true,
  imports: [TPipe, 
    RouterLink,
    ImgFallbackDirective,
    IconComponent,
    NavbarComponent,
    FooterComponent,
    WhatsappFabComponent,
  ],
  templateUrl: './service-detail.html',
  styleUrl: './service-detail.css',
})
export class ServiceDetailComponent {
  private i18n = inject(LangService);
  readonly booking = inject(BookingService);
  private route = inject(ActivatedRoute);
  private data = inject(DataService);
  private seo = inject(SeoService);

  readonly toSlug = toSlug;

  private slug = toSignal(this.route.paramMap.pipe(map((p) => p.get('slug') ?? '')), {
    initialValue: '',
  });

  readonly service = computed(() => findBySlug(this.data.services(), this.slug()));

  /** The rest of the range, so the page is never a dead end. */
  readonly others = computed(() => {
    const current = this.service();
    return this.data.services().filter((s) => s.id !== current?.id);
  });

  constructor() {
    effect(() => {
      const service = this.service();
      if (!service) return;
      this.seo.set({
        title: `${service.title} | SJ Sunrise Services`,
        description: service.description.slice(0, 300),
        image: service.image,
      });
    });
  }

  quoteLink(): string {
    const title = this.service()?.title ?? '';
    const text = encodeURIComponent(
      `${this.i18n.t('Hi SJ Sunrise Services! I would like a quote for *{s}*.', { s: this.i18n.t(title) })}\n\n${this.i18n.t('Name')}: \n${this.i18n.t('Area')}: \n${this.i18n.t('Details')}: `
    );
    return `${BUSINESS.whatsapp}?text=${text}`;
  }
}
