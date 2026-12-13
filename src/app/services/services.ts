import { TPipe } from '../shared/i18n/t.pipe';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DataService } from '../admin/services/data.service';
import { ImgFallbackDirective } from '../shared/img-fallback.directive';
import { IconComponent } from '../shared/icon';
import { NavbarComponent } from '../shared/navbar/navbar';
import { FooterComponent } from '../shared/footer/footer';
import { WhatsappFabComponent } from '../shared/whatsapp-fab/whatsapp-fab';
import { toSlug } from '../shared/slug';

@Component({
  selector: 'app-services',
  standalone: true,
  imports: [TPipe, 
    RouterLink,
    ImgFallbackDirective,
    IconComponent,
    NavbarComponent,
    FooterComponent,
    WhatsappFabComponent,
  ],
  templateUrl: './services.html',
  styleUrl: './services.css',
})
export class ServicesComponent {
  private dataService = inject(DataService);

  /** Live content — updates when Firestore data arrives after first paint. */
  readonly serviceList = this.dataService.services;

  readonly toSlug = toSlug;
}
