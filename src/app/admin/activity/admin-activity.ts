import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DataService, ActivityLog } from '../services/data.service';

@Component({
  selector: 'app-admin-activity',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './admin-activity.html',
  styleUrl: './admin-activity.css'
})
export class AdminActivityComponent implements OnInit {
  private data = inject(DataService);

  logs: ActivityLog[] = [];
  showClearConfirm = false;

  ngOnInit(): void {
    this.logs = this.data.getActivityLog();
  }

  clearLog(): void {
    this.data.clearActivityLog();
    this.logs = [];
    this.showClearConfirm = false;
  }

  relativeTime(timestamp: number): string {
    const diff = Date.now() - timestamp;
    const mins  = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days  = Math.floor(diff / 86400000);
    if (mins < 1)   return 'Just now';
    if (mins < 60)  return `${mins}m ago`;
    if (hours < 24) return `${hours}h ago`;
    if (days < 7)   return `${days}d ago`;
    return new Date(timestamp).toLocaleDateString('en-MY', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  fullTime(timestamp: number): string {
    return new Date(timestamp).toLocaleString('en-MY');
  }

  typeIcon(type: ActivityLog['type']): string {
    const icons: Record<ActivityLog['type'], string> = {
      project:     '◈',
      service:     '★',
      team:        '▲',
      certificate: '✦',
      home:        '⌂'
    };
    return icons[type];
  }
}
