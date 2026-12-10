import { Routes } from '@angular/router';
import { authGuard } from './guards/auth.guard';
import { AdminLoginComponent } from './login/admin-login';
import { AdminLayoutComponent } from './admin-layout/admin-layout';
import { AdminDashboardComponent } from './dashboard/admin-dashboard';
import { AdminHomeComponent } from './home/admin-home';
import { AdminProjectsComponent } from './projects/admin-projects';
import { AdminServicesManagementComponent } from './services-mgmt/admin-services';
import { AdminTeamComponent } from './team/admin-team';
import { AdminCertificatesComponent } from './certificates/admin-certificates';
import { AdminActivityComponent } from './activity/admin-activity';

export const adminRoutes: Routes = [
  { path: 'login', component: AdminLoginComponent },
  {
    path: '',
    component: AdminLayoutComponent,
    canActivate: [authGuard],
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: 'dashboard',    component: AdminDashboardComponent },
      { path: 'home',         component: AdminHomeComponent },
      { path: 'projects',     component: AdminProjectsComponent },
      { path: 'services',     component: AdminServicesManagementComponent },
      { path: 'team',         component: AdminTeamComponent },
      { path: 'certificates', component: AdminCertificatesComponent },
      { path: 'activity',     component: AdminActivityComponent },
    ]
  }
];
