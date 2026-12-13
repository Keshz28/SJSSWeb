import { TPipe } from '../shared/i18n/t.pipe';
import { Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DataService, Certificate } from '../admin/services/data.service';
import { ImgFallbackDirective } from '../shared/img-fallback.directive';
import { IconComponent } from '../shared/icon';
import { ModalDirective } from '../shared/modal.directive';
import { ClickableDirective } from '../shared/clickable.directive';
import { NavbarComponent } from '../shared/navbar/navbar';
import { FooterComponent } from '../shared/footer/footer';
import { WhatsappFabComponent } from '../shared/whatsapp-fab/whatsapp-fab';

type CompanyTab = 'SJ' | 'Sinar' | 'Directory';

@Component({
  selector: 'app-about',
  standalone: true,
  imports: [TPipe, CommonModule, ImgFallbackDirective, IconComponent, ModalDirective, ClickableDirective, NavbarComponent, FooterComponent, WhatsappFabComponent],
  templateUrl: './about.html',
  styleUrl: './about.css'
})
export class AboutComponent {
  private dataService = inject(DataService);

  // Derived from live content, so admin edits appear without a reload.
  readonly sjCertificates    = computed(() => this.dataService.certificates().filter(c => c.company === 'SJ'));
  readonly sinarCertificates = computed(() => this.dataService.certificates().filter(c => c.company === 'Sinar'));
  readonly sjDirectoryList    = computed(() => this.dataService.team().filter(m => m.company === 'SJ'));
  readonly sinarDirectoryList = computed(() => this.dataService.team().filter(m => m.company === 'Sinar'));

  // --- STATE MANAGEMENT ---
  readonly activeTab    = signal<CompanyTab>('SJ');
  readonly directoryTab = signal<'' | 'SJ' | 'Sinar'>('');

  readonly showDirectory = computed(() => this.activeTab() === 'Directory');
  readonly currentList = computed(() =>
    this.activeTab() === 'Sinar' ? this.sinarCertificates() : this.sjCertificates()
  );
  readonly directoryList = computed(() =>
    this.directoryTab() === 'SJ' ? this.sjDirectoryList() : this.sinarDirectoryList()
  );

  switchTab(tabName: CompanyTab): void {
    this.activeTab.set(tabName);
    this.directoryTab.set('');
  }

  switchDirectoryCompany(company: 'SJ' | 'Sinar'): void {
    this.directoryTab.set(company);
  }

  // --- MODAL LOGIC ---
  selectedCert: Certificate | null = null;
  currentSlideIndex = 0;

  openModal(cert: Certificate): void {
    this.selectedCert      = cert;
    this.currentSlideIndex = 0;
  }

  closeModal(): void {
    this.selectedCert = null;
  }

  nextSlide(): void {
    if (!this.selectedCert) return;
    if (this.currentSlideIndex < this.selectedCert.gallery.length - 1) {
      this.currentSlideIndex++;
    } else {
      this.currentSlideIndex = 0;
    }
  }

  prevSlide(): void {
    if (!this.selectedCert) return;
    if (this.currentSlideIndex > 0) {
      this.currentSlideIndex--;
    } else {
      this.currentSlideIndex = this.selectedCert.gallery.length - 1;
    }
  }
}
