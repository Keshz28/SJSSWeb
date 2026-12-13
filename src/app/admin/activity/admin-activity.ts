import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DataService, ActivityLog, ContentDoc } from '../services/data.service';
import { relativeTime } from '../shared/relative-time';

@Component({
  selector: 'app-admin-activity',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './admin-activity.html',
  styleUrl: './admin-activity.css'
})
export class AdminActivityComponent implements OnInit {
  private data = inject(DataService);

  readonly logs = signal<ActivityLog[]>([]);
  readonly loading = signal(true);
  readonly error = signal('');

  readonly relativeTime = relativeTime;

  async ngOnInit(): Promise<void> {
    try {
      this.logs.set(await this.data.getActivityLog());
    } catch {
      this.error.set('Could not load the activity log. Refresh to try again.');
    } finally {
      this.loading.set(false);
    }
  }

  fullTime(iso: string): string {
    return new Date(iso).toLocaleString('en-MY');
  }

  /** CSS class suffix used by the existing styles. */
  type(doc: ContentDoc): string {
    return ({ projects: 'project', services: 'service', team: 'team', certificates: 'certificate', home: 'home' })[doc];
  }

  typeIcon(doc: ContentDoc): string {
    return ({ projects: '◈', services: '★', team: '▲', certificates: '✦', home: '⌂' })[doc];
  }
}
