import { TPipe } from '../i18n/t.pipe';
import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IconComponent } from '../icon';
import { BUSINESS } from '../site.config';

/**
 * Site footer, shared by every page.
 *
 * Was duplicated across five templates and had already drifted — the About
 * page copy was missing the Contact link and both social links.
 */
@Component({
  selector: 'app-footer',
  standalone: true,
  imports: [TPipe, RouterLink, IconComponent],
  templateUrl: './footer.html',
  styleUrl: './footer.css',
})
export class FooterComponent {
  readonly business = BUSINESS;
  readonly year = new Date().getFullYear();
}
