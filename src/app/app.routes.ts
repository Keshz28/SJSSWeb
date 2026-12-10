import { Routes } from '@angular/router';
import { HomeComponent } from './home/home';
import { ServicesComponent } from './services/services';
import { ProjectsComponent } from './projects/projects';
import { ContactComponent } from './contact/contact';
import { AboutComponent } from './about/about';
import { ServiceDetailComponent } from './services/service-detail/service-detail';
import { ProjectDetailComponent } from './projects/project-detail/project-detail';

export const routes: Routes = [
  {
    path: '',
    component: HomeComponent,
    data: {
      seo: {
        title: 'SJ Sunrise Services | Renovation & Maintenance, Klang Valley',
        description:
          'SSM and CIDB registered renovation, building maintenance, plumbing, aircond and temple altar specialists serving Puchong and the wider Klang Valley. Free site visits and quotes.',
      },
    },
  },
  {
    path: 'services',
    component: ServicesComponent,
    data: {
      seo: {
        title: 'Our Services | SJ Sunrise Services',
        description:
          'Engineering jobs, building maintenance, renovation, plumbing and electrical, cleaning and landscaping, aircond servicing and temple altar craftsmanship across Klang Valley.',
        image: '/assets/Images/services_img.jpg',
      },
    },
  },
  {
    path: 'services/:slug',
    component: ServiceDetailComponent,
  },
  {
    path: 'projects',
    component: ProjectsComponent,
    data: {
      seo: {
        title: 'Our Projects | SJ Sunrise Services',
        description:
          'Browse completed residential, commercial, industrial and temple renovation projects by SJ Sunrise Services and Sinar Jasa Trading across Malaysia.',
      },
    },
  },
  {
    path: 'projects/:slug',
    component: ProjectDetailComponent,
  },
  {
    path: 'contact',
    component: ContactComponent,
    data: {
      seo: {
        title: 'Contact Us | SJ Sunrise Services',
        description:
          'Get a free site visit and no-obligation renovation quote. Call or WhatsApp +60 19-377 7755, or reach us at our Puchong, Selangor office. Open Mon to Sat.',
      },
    },
  },
  {
    path: 'about',
    component: AboutComponent,
    data: {
      seo: {
        title: 'Our Qualifications | SJ Sunrise Services',
        description:
          'SJ Sunrise Services and Sinar Jasa Trading are fully registered with SSM and hold a valid CIDB licence. View our official certifications and meet the team.',
        image: '/assets/Images/AboutImg.jpg',
      },
    },
  },
  { path: 'admin', loadChildren: () => import('./admin/admin.routes').then(m => m.adminRoutes) },
];
