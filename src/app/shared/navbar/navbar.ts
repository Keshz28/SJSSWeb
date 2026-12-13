import { TPipe } from '../i18n/t.pipe';
import { LangToggleComponent } from '../i18n/lang-toggle';
import { BookingService } from '../booking/booking.service';
import {
  Component,
  DOCUMENT,
  HostListener,
  afterNextRender,
  inject,
  input,
  signal,
} from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter } from 'rxjs/operators';
import { ThemeToggleComponent } from '../theme-toggle/theme-toggle';
import { BUSINESS } from '../site.config';

/**
 * Site navigation, shared by every page.
 *
 * Previously this markup was duplicated in all five page templates with the
 * active link hardcoded per copy — which had already drifted. `routerLinkActive`
 * now derives the active state, and there is one place to change the menu.
 */
@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [TPipe, LangToggleComponent, RouterLink, RouterLinkActive, ThemeToggleComponent],
  templateUrl: './navbar.html',
  styleUrl: './navbar.css',
})
export class NavbarComponent {
  private router = inject(Router);
  private doc = inject(DOCUMENT);
  readonly booking = inject(BookingService);

  /** Home lets the hero show through until the user scrolls; inner pages don't. */
  readonly overlayHero = input(false);

  readonly whatsapp = BUSINESS.whatsapp;

  readonly scrolled = signal(false);
  readonly menuOpen = signal(false);

  constructor() {
    // Close the mobile menu on navigation, otherwise it stays open over the
    // new page.
    this.router.events
      .pipe(filter((e) => e instanceof NavigationEnd))
      .subscribe(() => this.closeMenu());

    afterNextRender(() => this.updateScrolled());
  }

  @HostListener('window:scroll')
  onScroll(): void {
    this.updateScrolled();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.menuOpen()) this.closeMenu();
  }

  toggleMenu(): void {
    this.menuOpen.update((open) => !open);
    this.doc.body.classList.toggle('nav-menu-open', this.menuOpen());
  }

  closeMenu(): void {
    this.menuOpen.set(false);
    this.doc.body.classList.remove('nav-menu-open');
  }

  private updateScrolled(): void {
    this.scrolled.set(window.scrollY > 24);
  }
}
