import { TPipe } from '../shared/i18n/t.pipe';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  DataService,
  ProjectCategory,
  PROJECT_CATEGORIES,
} from '../admin/services/data.service';
import { ImgFallbackDirective } from '../shared/img-fallback.directive';
import { IconComponent } from '../shared/icon';
import { NavbarComponent } from '../shared/navbar/navbar';
import { FooterComponent } from '../shared/footer/footer';
import { WhatsappFabComponent } from '../shared/whatsapp-fab/whatsapp-fab';
import { toSlug } from '../shared/slug';
import { isRealPhoto, photosFirst } from '../shared/project-media';
import { SpecCoverComponent } from '../shared/spec-cover/spec-cover';

type Filter = ProjectCategory | 'All';

@Component({
  selector: 'app-projects',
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
  templateUrl: './projects.html',
  styleUrl: './projects.css',
})
export class ProjectsComponent {
  private dataService = inject(DataService);

  /** Live content — updates when Firestore data arrives after first paint. */
  readonly projectList = this.dataService.projects;

  readonly toSlug = toSlug;
  readonly isRealPhoto = isRealPhoto;

  readonly activeFilter = signal<Filter>('All');

  /** Only offer filters that actually match something. */
  readonly filters = computed<Filter[]>(() => {
    const present = new Set(this.projectList().map((p) => p.category));
    return ['All', ...PROJECT_CATEGORIES.filter((c) => present.has(c))];
  });

  readonly visibleProjects = computed(() => {
    const filter = this.activeFilter();
    return photosFirst(filter === 'All'
      ? this.projectList()
      : this.projectList().filter((p) => p.category === filter));
  });

  countFor(filter: Filter): number {
    return filter === 'All'
      ? this.projectList().length
      : this.projectList().filter((p) => p.category === filter).length;
  }

  setFilter(filter: Filter): void {
    this.activeFilter.set(filter);
  }
}
