import { saveEnquiry } from '../shared/enquiry';
import { LangService } from '../shared/i18n/lang.service';
import { TPipe } from '../shared/i18n/t.pipe';
import { BookingService } from '../shared/booking/booking.service';
import { Component, inject, signal } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { FormsModule } from '@angular/forms';
import { RevealDirective } from '../shared/reveal.directive';
import { ImgFallbackDirective } from '../shared/img-fallback.directive';
import { IconComponent } from '../shared/icon';
import { CREDENTIALS, SERVICE_AREAS, BUSINESS } from '../shared/site.config';
import { NavbarComponent } from '../shared/navbar/navbar';
import { FooterComponent } from '../shared/footer/footer';
import { WhatsappFabComponent } from '../shared/whatsapp-fab/whatsapp-fab';

@Component({
  selector: 'app-contact',
  standalone: true,
  imports: [TPipe, FormsModule, RevealDirective, ImgFallbackDirective, IconComponent, NavbarComponent, FooterComponent, WhatsappFabComponent],
  templateUrl: './contact.html',
  styleUrl: './contact.css'
})
export class ContactComponent {
  private i18n = inject(LangService);
  readonly booking = inject(BookingService);
  private readonly whatsappNumber = '60193777755';

  readonly serviceAreas = SERVICE_AREAS;
  readonly business = BUSINESS;

  /** Only credentials that have actually been filled in are shown. */
  readonly credentials = CREDENTIALS.filter((c) => c.value.trim().length > 0);

  private sanitizer = inject(DomSanitizer);

  /**
   * Google Maps embed for the office. This URL form needs no API key, and the
   * only interpolated value is our own address constant.
   */
  readonly mapUrl: SafeResourceUrl = this.sanitizer.bypassSecurityTrustResourceUrl(
    'https://maps.google.com/maps?q=' +
      encodeURIComponent(
        `${BUSINESS.street}, ${BUSINESS.postcode} ${BUSINESS.city}, ${BUSINESS.region}, Malaysia`
      ) +
      '&z=15&output=embed'
  );

  serviceOptions: string[] = [
    'Engineering Jobs',
    'Building Maintenance',
    'Renovation',
    'Plumbing & Electrical',
    'Cleaning Services & Landscaping',
    'Aircond Services',
    'Temple Altars',
    'Other / Not sure',
  ];

  form = {
    name: '',
    phone: '',
    service: '',
    message: '',
  };

  submitted = false;

  // FAQ accordion — first item open by default
  openFaq = 0;

  toggleFaq(index: number): void {
    this.openFaq = this.openFaq === index ? -1 : index;
  }

  get isValid(): boolean {
    return this.form.name.trim().length > 0 && this.form.phone.trim().length > 0;
  }

  /**
   * Link to the composed WhatsApp message. Held as a signal so the confirmation
   * panel can offer it directly — window.open() is silently swallowed by popup
   * blockers, which previously left the user with no feedback at all.
   */
  readonly sentLink = signal('');

  sendToWhatsApp(): void {
    this.submitted = true;
    if (!this.isValid) return;

    const lines = [
      this.i18n.t("Hi SJ Sunrise Services! I'd like to request a quote."),
      ``,
      `*${this.i18n.t('Name')}:* ${this.form.name.trim()}`,
      `*${this.i18n.t('Phone')}:* ${this.form.phone.trim()}`,
      `*${this.i18n.t('Service')}:* ${this.i18n.t(this.form.service || 'Not specified')}`,
    ];

    if (this.form.message.trim()) {
      lines.push(`*${this.i18n.t('Details')}:* ${this.form.message.trim()}`);
    }

    const text = encodeURIComponent(lines.join('\n'));
    const url = `https://wa.me/${this.whatsappNumber}?text=${text}`;

    this.sentLink.set(url);
    window.open(url, '_blank');
    saveEnquiry({
      kind: 'quote',
      name: this.form.name.trim(),
      phone: this.form.phone.trim(),
      work: this.form.service ? [this.form.service] : [],
      notes: this.form.message.trim() || undefined,
      lang: this.i18n.lang(),
    });
  }

  /** Return to a blank form to send another enquiry. */
  reset(): void {
    this.form = { name: '', phone: '', service: '', message: '' };
    this.submitted = false;
    this.sentLink.set('');
  }
}
