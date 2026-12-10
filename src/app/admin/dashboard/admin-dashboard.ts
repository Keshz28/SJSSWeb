import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { DataService } from '../services/data.service';

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './admin-dashboard.html',
  styleUrl: './admin-dashboard.css'
})
export class AdminDashboardComponent implements OnInit {
  private data = inject(DataService);

  projectCount = 0;
  serviceCount = 0;
  teamCount = 0;
  totalMediaCount = 0;

  ngOnInit(): void {
    const projects = this.data.getProjects();
    this.projectCount    = projects.length;
    this.serviceCount    = this.data.getServices().length;
    this.teamCount       = this.data.getTeam().length;
    this.totalMediaCount = projects.reduce((sum, p) => sum + p.gallery.length, 0);
  }
}
