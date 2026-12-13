import { withSitePhotos, withoutWithdrawn } from '../../shared/project-media';
import { Injectable, PLATFORM_ID, afterNextRender, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
// Firestore is imported dynamically (see `fsApi`) so the SDK stays out of the
// initial bundle — the public site must not pay for it on first paint.
import type { Firestore } from 'firebase/firestore';
import { firebaseConfig, FIRESTORE_DATABASE_ID } from './firebase.config';

export interface GalleryItem {
  type: 'image' | 'video';
  url: string;
}

export type ProjectCategory = 'Residential' | 'Commercial' | 'Industrial' | 'Temple';

export const PROJECT_CATEGORIES: ProjectCategory[] =
  ['Residential', 'Commercial', 'Industrial', 'Temple'];

export interface Project {
  id: number;
  title: string;
  thumb: string;
  description: string;
  gallery: GalleryItem[];
  /** Optional on stored records; backfilled from the title by `repair()`. */
  category?: ProjectCategory;
}

export interface Service {
  id: number;
  title: string;
  image: string;
  description: string;
  galleryImage: string;
}

export interface TeamMember {
  id: number;
  name: string;
  thumb: string;
  role: string;
  phone: string;
  email: string;
  company: 'SJ' | 'Sinar';
}

export interface Certificate {
  id: number;
  title: string;
  thumb: string;
  description: string;
  gallery: GalleryItem[];
  company: 'SJ' | 'Sinar';
}

export interface Testimonial {
  id: number;
  quote: string;
  name: string;
  /** The project or place the review refers to — shown under the reviewer's name. */
  location: string;
  /** 1–5. Rendered as stars on the home page. */
  rating: number;
}

export interface Transformation {
  id: number;
  /** The place being shown, e.g. "Full home renovation — Rawang, Selangor". */
  caption: string;
  beforeSrc: string;
  afterSrc: string;
}

/**
 * The curated parts of the home page. Everything here is editable from
 * Admin → Home Page; the rest of the home page is static copy.
 */
export interface HomeContent {
  /** Ids of the projects shown in "Featured Projects", in display order. */
  featuredProjectIds: number[];
  testimonials: Testimonial[];
  transformations: Transformation[];
}

/** The featured grid is laid out for three cards. */
export const MAX_FEATURED = 3;
/** Two before/after sliders fit the row; more reads as clutter. */
export const MAX_TRANSFORMATIONS = 2;
/** Reviews start auto-scrolling once there are more than one row of them. */
export const REVIEWS_PER_VIEW = 3;

export interface ActivityLog {
  id: string;
  action: string;
  type: 'project' | 'service' | 'team' | 'certificate' | 'home';
  timestamp: number;
}

export const DEFAULT_PROJECTS: Project[] = [
  {
    id: 1, title: 'Sari Alamanda, Sungai Choh, Housing Project', category: 'Residential',
    thumb: '/assets/Images/renovation_img.jpg',
    description: 'A complete renovation of the housing area including new amenities.',
    gallery: [
      { type: 'video', url: '/assets/Videos/Alamanda1.mp4' },
      { type: 'video', url: '/assets/Videos/Alamanda2.mp4' },
      { type: 'video', url: '/assets/Videos/Alamanda3.mp4' },
      { type: 'video', url: '/assets/Videos/Alamanda4.mp4' },
      { type: 'video', url: '/assets/Videos/Alamanda5.mp4' },
      { type: 'video', url: '/assets/Videos/Alamanda6.mp4' },
      { type: 'video', url: '/assets/Videos/Alamanda7.mp4' },
      { type: 'video', url: '/assets/Videos/Alamanda8.mp4' },
      { type: 'video', url: '/assets/Videos/Alamanda9.mp4' },
      { type: 'video', url: '/assets/Videos/Alamanda10.mp4' },
      { type: 'video', url: '/assets/Videos/Alamanda11.mp4' },
    ]
  },
  { id: 2, title: 'Temple', category: 'Temple', thumb: '/assets/Images/temple_img.jpg', description: 'A complete renovation of the temple.', gallery: [{ type: 'video', url: '/assets/Videos/Temple1.mp4' }, { type: 'video', url: '/assets/Videos/Temple2.mp4' }, { type: 'video', url: '/assets/Videos/Temple3.mp4' }, { type: 'video', url: '/assets/Videos/Temple4.mp4' }, { type: 'video', url: '/assets/Videos/Temple5.mp4' }, { type: 'video', url: '/assets/Videos/Temple6.mp4' }] },
  { id: 3, title: 'LSH33, Sentul', category: 'Residential', thumb: '/assets/Images/image1.jpg', description: 'A modern residential project in Sentul.', gallery: [{ type: 'video', url: '/assets/Videos/LSH33.mp4' }] },
  { id: 4, title: 'M Residence, Country Homes, Rawang', category: 'Residential', thumb: '/assets/Images/Reno.jpg', description: 'Renovation and landscaping of residential property in Country Homes.', gallery: [{ type: 'video', url: '/assets/Videos/MResidents.mp4' }] },
  { id: 5, title: 'Industrial, Kuala Kubu Bharu', category: 'Industrial', thumb: '/assets/Images/engineringjobs_img.jpg', description: 'Renovation of residential units in Kuala Kubu Bharu.', gallery: [{ type: 'image', url: '/assets/Images/engineringjobs_img.jpg' }] },
  { id: 6, title: 'Damansara Intan', category: 'Commercial', thumb: '/assets/Images/services_img.jpg', description: 'Renovation of office space in Damansara Intan.', gallery: [{ type: 'video', url: '/assets/Videos/DamansaraIntan1.mp4' }] }
];

export const DEFAULT_SERVICES: Service[] = [
  { id: 1, title: 'Engineering Jobs', image: '/assets/Images/engineringjobs_img.jpg', description: 'We provide specialized recruitment and staffing solutions for engineering professionals across construction, civil, mechanical, and electrical projects.', galleryImage: '/assets/Images/engineringjobs_img.jpg' },
  { id: 2, title: 'Building Maintenance', image: '/assets/Images/maintanance_img.jpg', description: 'We offer comprehensive ongoing care for your property, including routine inspections, preventive repairs, and system upkeep to ensure everything runs smoothly.', galleryImage: '/assets/Images/maintanance_img.jpg' },
  { id: 3, title: 'Renovation', image: '/assets/Images/renovation_img.jpg', description: 'Our team handles complete transformation projects, from kitchen and bathroom remodels to office fit-outs and structural refurbishments.', galleryImage: '/assets/Images/renovation_img.jpg' },
  { id: 4, title: 'Plumbing and Electrical', image: '/assets/Images/plumbing_img.jpg', description: 'We install, repair, and maintain all critical systems—from pipes and fixtures to wiring, panels, and lighting—ensuring safety and functionality.', galleryImage: '/assets/Images/plumbing_img.jpg' },
  { id: 5, title: 'Cleaning Services & Landscaping', image: '/assets/Images/cleaning_img.jpg', description: 'We provide a full suite of property care, including deep cleaning, regular janitorial services, gardening, lawn maintenance, and hardscaping.', galleryImage: '/assets/Images/cleaning_img.jpg' },
  { id: 6, title: 'Aircond Services', image: '/assets/Images/aircond_img.jpg', description: 'We specialize in the installation, servicing, repair, and maintenance of all air conditioning and ventilation systems for optimal comfort.', galleryImage: '/assets/Images/aircond_img.jpg' },
  // Represented by the joinery craft rather than a devotional scene, so the card
  // stays respectful and carries no religious imagery.
  { id: 7, title: 'Temple Altars', image: '/assets/Images/main/service-temple-altars.jpg', description: 'We design, construct, and restore sacred temple altars and ritual spaces with traditional and modern craftsmanship with reverent detail.', galleryImage: '/assets/Images/main/service-temple-altars.jpg' }
];

const DEFAULT_TEAM: TeamMember[] = [
  { id: 1, name: 'Mr. Surase Rajagopal', thumb: '', role: 'Director', phone: '+60 19-377 7755', email: 'sjsunriseservices@gmail.com', company: 'SJ' },
  { id: 2, name: 'Mr. Surase Rajagopal', thumb: '', role: 'Executive Director', phone: '+60 19-377 7755', email: 'sjsunriseservices@gmail.com', company: 'Sinar' },
  { id: 3, name: 'Mrs. Elan Selvi Govindasamy', thumb: '/assets/Images/ProfileSelvi.jpeg', role: 'Director', phone: '+60 16-222 7448', email: 'elanjash@gmail.com', company: 'Sinar' },
  { id: 4, name: 'Mr. Sukesh Surase', thumb: '/assets/Images/ProfileKesh.jpg', role: 'Operations Manager', phone: '+60 10-285 3920', email: 'surasesukesh@gmail.com', company: 'Sinar' },
  { id: 5, name: 'Ms. Jashveena Surase', thumb: '/assets/Images/ProfileJash.jpeg', role: 'Accounts and Purchasing', phone: '+60 14-922 9908', email: 'sinarjasatrading@yahoo.com', company: 'Sinar' },
  { id: 6, name: 'Mr. Vijai @ Jai', thumb: '', role: 'Project Manager', phone: '+60 13-797 1200', email: 'sinarjasatrading@yahoo.com', company: 'Sinar' },
  { id: 7, name: 'Mr. Gana', thumb: '', role: 'Marketing Manager', phone: '+60 19-383 5514', email: 'sinarjasatrading@yahoo.com', company: 'Sinar' },
];

const DEFAULT_CERTIFICATES: Certificate[] = [
  { id: 1, company: 'Sinar', title: 'Sinar Jasa - SSM', thumb: '/assets/Images/ssm_logo.png', description: 'Registered with the Companies Commission of Malaysia (Sinar Jasa).', gallery: [{ type: 'image', url: '/assets/Images/ssm1.png' }, { type: 'image', url: '/assets/Images/ssm2.png' }, { type: 'image', url: '/assets/Images/ssm3.png' }, { type: 'image', url: '/assets/Images/form_a1.png' }, { type: 'image', url: '/assets/Images/form_a2.png' }, { type: 'image', url: '/assets/Images/form_a3.png' }, { type: 'image', url: '/assets/Images/form_a4.png' }, { type: 'image', url: '/assets/Images/form_a5.png' }] },
  // TODO(content): certificates 2 and 3 still need the real scanned documents uploaded
  // via the admin panel. They currently fall back to the issuing body's logo.
  { id: 2, company: 'Sinar', title: 'Sinar Jasa - CIDB', thumb: '/assets/Images/cidb_logo.png', description: 'CIDB License for Sinar Jasa Trading.', gallery: [{ type: 'image', url: '/assets/Images/cidb_logo.png' }] },
  { id: 3, company: 'SJ', title: 'SJ Sunrise Services - SSM', thumb: '/assets/Images/ssm_logo.png', description: 'Registered with the Companies Commission of Malaysia (SJ Sunrise Services).', gallery: [{ type: 'image', url: '/assets/Images/ssm_logo.png' }] }
];

/**
 * Home page defaults. `featuredProjectIds` points at DEFAULT_PROJECTS entries:
 * Sari Alamanda (1), M Residence (4) and Temple (2).
 */
export const DEFAULT_HOME: HomeContent = {
  featuredProjectIds: [1, 4, 2],
  testimonials: [
    { id: 1, rating: 5, name: 'Raj Kumaran',  location: 'Sari Alamanda, Sungai Choh',        quote: 'The team was incredibly professional and finished the renovation on time. Our new home looks absolutely stunning. Would highly recommend!' },
    { id: 2, rating: 5, name: 'Priya Nair',   location: 'Temple Renovation, KL',             quote: 'Very transparent quotation, no hidden costs. The workmanship on our temple altar exceeded all expectations. A truly dedicated team.' },
    { id: 3, rating: 5, name: 'Ahmad Faris',  location: 'LSH33, Sentul',                     quote: 'Free site visit, detailed quote, and fast execution. CIDB certified so we felt safe throughout. Our office renovation was flawless.' },
    // Placeholders so the auto-scroll can be seen working — replace the wording
    // with real reviews from Admin → Home Page → Client Reviews.
    { id: 4, rating: 5, name: 'Lim Wei Sheng', location: 'M Residence, Country Homes, Rawang', quote: 'Kitchen and bathroom remodel finished in three weeks with no surprises on the final bill. The site was swept clean every evening before they left.' },
    { id: 5, rating: 5, name: 'Nurul Aisyah',  location: 'Damansara Intan',                    quote: 'We had a burst pipe on a Friday and they were on site the same afternoon. Proper repair, proper invoice, and they followed up the week after.' },
  ],
  transformations: [
    // Same house type on the same estate: a standard unit, and one of ours finished.
    { id: 1, caption: 'Sari Alamanda, Sungai Choh — standard unit vs. our finished renovation', beforeSrc: '/assets/Images/projects/alamanda-before.jpg', afterSrc: '/assets/Images/projects/alamanda-after.jpg' },
  ],
};

/**
 * Legacy asset paths that were never shipped. Existing visitors may already have
 * these cached in localStorage, and they were seeded into Firestore on first run,
 * so fixing the DEFAULT_* arrays alone is not enough — stored copies are repaired
 * on read via `repairAssets()`.
 */
const ASSET_REWRITES: Record<string, string> = {
  '/assets/project1-thumb.jpg':      '/assets/Images/renovation_img.jpg',
  '/assets/project2-thumb.jpg':      '/assets/Images/temple_img.jpg',
  '/assets/project3-thumb.jpg':      '/assets/Images/image1.jpg',
  '/assets/project4-thumb.jpg':      '/assets/Images/Reno.jpg',
  '/assets/project5-thumb.jpg':      '/assets/Images/engineringjobs_img.jpg',
  '/assets/project5-1.jpg':          '/assets/Images/engineringjobs_img.jpg',
  '/assets/project6-thumb.jpg':      '/assets/Images/services_img.jpg',
  '/assets/cidb-license.jpg':        '/assets/Images/cidb_logo.png',
  '/assets/Images/sinar-ssm1.jpg':   '/assets/Images/ssm_logo.png',
  '/assets/Videos/LSH33-1.mp4':      '/assets/Videos/LSH33.mp4',
  '/assets/Videos/MResidence1.mp4':  '/assets/Videos/MResidents.mp4',
  '/assets/Images/surase_profile.jpg': '',
};

/** Missing assets with no sensible stand-in — dropped from galleries entirely. */
const DEAD_ASSETS = new Set([
  '/assets/project1-1.jpg',
  '/assets/project1-2.jpg',
  '/assets/project2-plan.jpg',
  '/assets/project3-1.jpg',
  '/assets/project4-1.jpg',
  '/assets/project4-2.jpg',
  '/assets/Images/sinar-ssm2.jpg',
]);

/** Best-effort category for projects stored before the field existed. */
function inferCategory(title: string, description: string): ProjectCategory {
  const text = `${title} ${description}`.toLowerCase();

  if (/temple|altar|shrine/.test(text)) return 'Temple';
  if (/industrial|factory|warehouse|plant/.test(text)) return 'Industrial';
  if (/office|commercial|shop|retail|intan/.test(text)) return 'Commercial';
  return 'Residential';
}

/**
 * Coerces a stored or remote home document into a complete `HomeContent`.
 * Copies written before a field existed come back partial, and the caps are
 * enforced here so a hand-edited document cannot push a fourth card into a
 * three-card grid.
 */
function normalizeHome(raw: unknown): HomeContent {
  const src = (raw ?? {}) as Partial<HomeContent>;

  const ids = src.featuredProjectIds;
  const featuredProjectIds = Array.isArray(ids)
    // Deduplicated because the same project twice would collide as a track key.
    ? [...new Set(ids.filter((id): id is number => typeof id === 'number'))].slice(0, MAX_FEATURED)
    : [...DEFAULT_HOME.featuredProjectIds];

  const rawReviews = src.testimonials as Partial<Testimonial>[] | undefined;
  const testimonials = Array.isArray(rawReviews)
    ? rawReviews.map((t, i) => ({
        id:       typeof t?.id === 'number' ? t.id : i + 1,
        quote:    t?.quote ?? '',
        name:     t?.name ?? '',
        location: t?.location ?? '',
        rating:   clampRating(t?.rating),
      }))
    : DEFAULT_HOME.testimonials.map((t) => ({ ...t }));

  const rawTransformations = src.transformations as Partial<Transformation>[] | undefined;
  const transformations = Array.isArray(rawTransformations)
    ? rawTransformations.slice(0, MAX_TRANSFORMATIONS).map((t, i) => ({
        id:        typeof t?.id === 'number' ? t.id : i + 1,
        caption:   t?.caption ?? '',
        beforeSrc: t?.beforeSrc ?? '',
        afterSrc:  t?.afterSrc ?? '',
      }))
    : DEFAULT_HOME.transformations.map((t) => ({ ...t }));

  return { featuredProjectIds, testimonials, transformations };
}

function clampRating(value: unknown): number {
  const rating = Math.round(Number(value));
  return Number.isFinite(rating) ? Math.min(5, Math.max(1, rating)) : 5;
}

const LS_HOME         = 'sjss_home';
const LS_PROJECTS     = 'sjss_projects';
const LS_SERVICES     = 'sjss_services';
const LS_TEAM         = 'sjss_team';
const LS_CERTS        = 'sjss_certificates';
const LS_ACTIVITY     = 'sjss_activity_log';
const FS_COLL         = 'sjss_data';

@Injectable({ providedIn: 'root' })
export class DataService {
  private platformId = inject(PLATFORM_ID);
  private _db: Firestore | null = null;

  private get isBrowser(): boolean { return isPlatformBrowser(this.platformId); }

  /**
   * Reactive content for the public site. Seeded with DEFAULT_* so the
   * prerendered HTML and the client's first render agree, then refreshed from
   * local/remote storage after hydration.
   */
  readonly projects     = signal<Project[]>(DEFAULT_PROJECTS.map(withSitePhotos));
  readonly services     = signal<Service[]>(DEFAULT_SERVICES.map(withoutWithdrawn));
  readonly team         = signal<TeamMember[]>(DEFAULT_TEAM);
  readonly certificates = signal<Certificate[]>(DEFAULT_CERTIFICATES);
  readonly home         = signal<HomeContent>(DEFAULT_HOME);

  constructor() {
    afterNextRender(() => this.refresh());
  }

  /** Republishes stored content to the signals. */
  private refresh(): void {
    this.projects.set(this.getProjects());
    this.services.set(this.getServices());
    this.team.set(this.getTeam());
    this.certificates.set(this.getCertificates());
    this.home.set(this.getHome());
  }

  /**
   * Loads the Firestore SDK on demand. Keeping this dynamic removes ~1.8 MB
   * from the initial bundle for visitors who never touch the admin panel.
   */
  private async fsApi() {
    const [appMod, fsMod] = await Promise.all([
      import('firebase/app'),
      import('firebase/firestore'),
    ]);

    if (!this._db) {
      const app = appMod.getApps().length > 0 ? appMod.getApps()[0] : appMod.initializeApp(firebaseConfig);
      this._db = fsMod.getFirestore(app, FIRESTORE_DATABASE_ID);
    }

    return { db: this._db, doc: fsMod.doc, getDoc: fsMod.getDoc, setDoc: fsMod.setDoc };
  }

  /**
   * Syncs content from Firestore. Deliberately not awaited during bootstrap —
   * blocking first paint on a network round trip is worse than a late refresh.
   */
  async initialize(): Promise<void> {
    if (!this.isBrowser) return;
    if (firebaseConfig.apiKey.startsWith('PASTE_')) return;

    try {
      const { db, doc, getDoc } = await this.fsApi();

      const [pSnap, sSnap, tSnap, cSnap, hSnap] = await Promise.all([
        getDoc(doc(db, FS_COLL, 'projects')),
        getDoc(doc(db, FS_COLL, 'services')),
        getDoc(doc(db, FS_COLL, 'team')),
        getDoc(doc(db, FS_COLL, 'certificates')),
        getDoc(doc(db, FS_COLL, 'home')),
      ]);

      // Seeding is a privileged write under firestore.rules, so it only succeeds
      // for a signed-in admin. Anonymous visitors fall back to DEFAULT_* locally.
      if (pSnap.exists()) { this.localSave(LS_PROJECTS, pSnap.data()['items']); } else { await this.seed('projects', DEFAULT_PROJECTS); }
      if (sSnap.exists()) { this.localSave(LS_SERVICES, sSnap.data()['items']); } else { await this.seed('services', DEFAULT_SERVICES); }
      if (tSnap.exists()) { this.localSave(LS_TEAM, tSnap.data()['items']); } else { await this.seed('team', DEFAULT_TEAM); }
      if (cSnap.exists()) { this.localSave(LS_CERTS, cSnap.data()['items']); } else { await this.seed('certificates', DEFAULT_CERTIFICATES); }

      // Home content is a single object rather than a list, so it is stored flat.
      if (hSnap.exists()) { this.localSave(LS_HOME, normalizeHome(hSnap.data())); } else { await this.seedDoc('home', DEFAULT_HOME); }

      this.refresh();
    } catch (e) { console.warn('Firestore unavailable, using local data.', e); }
  }

  private localLoad<T>(key: string, defaults: T): T {
    if (!this.isBrowser) return defaults;
    const stored = localStorage.getItem(key);
    return stored ? JSON.parse(stored) : defaults;
  }

  private localSave<T>(key: string, data: T): void {
    if (!this.isBrowser) return;
    localStorage.setItem(key, JSON.stringify(data));
  }

  /** Writes starter content for a missing list document; a no-op when not authorised. */
  private async seed(docId: string, items: unknown[]): Promise<void> {
    return this.seedDoc(docId, { items });
  }

  /** Writes starter content for a missing document; a no-op when not authorised. */
  private async seedDoc(docId: string, payload: object): Promise<void> {
    try {
      const { db, doc, setDoc } = await this.fsApi();
      await setDoc(doc(db, FS_COLL, docId), { ...payload });
    } catch {
      /* Expected for anonymous visitors — local defaults are used instead. */
    }
  }

  /** Maps a legacy asset path to its replacement, or null if it should be dropped. */
  private rewriteUrl(url: string): string | null {
    if (DEAD_ASSETS.has(url)) return null;
    return url in ASSET_REWRITES ? ASSET_REWRITES[url] : url;
  }

  /** Rewrites legacy asset paths on stored records and reports whether anything changed. */
  private repair<T extends Record<string, any>>(items: T[]): { items: T[]; changed: boolean } {
    let changed = false;

    const repaired = items.map((item) => {
      const next: Record<string, any> = { ...item };

      for (const key of ['thumb', 'image', 'galleryImage']) {
        if (typeof next[key] === 'string' && next[key]) {
          const value = this.rewriteUrl(next[key]) ?? '';
          if (value !== next[key]) {
            next[key] = value;
            changed = true;
          }
        }
      }

      // Category was added after the first records were stored, so infer one
      // from the title rather than leaving older projects unfilterable.
      if ('gallery' in next && 'thumb' in next && !next['category'] && typeof next['title'] === 'string') {
        next['category'] = inferCategory(next['title'], next['description'] ?? '');
        changed = true;
      }

      if (Array.isArray(next['gallery'])) {
        const original: GalleryItem[] = next['gallery'];
        const gallery = original
          .map((g) => {
            const url = this.rewriteUrl(g.url);
            return url === null || url === '' ? null : { ...g, url };
          })
          .filter((g): g is GalleryItem => g !== null);

        if (gallery.length !== original.length || gallery.some((g, i) => g.url !== original[i].url)) {
          changed = true;
        }
        next['gallery'] = gallery;
      }

      return next as T;
    });

    return { items: repaired, changed };
  }

  private async firestoreSave(docId: string, items: unknown[]): Promise<void> {
    return this.firestoreSaveDoc(docId, { items });
  }

  private async firestoreSaveDoc(docId: string, payload: object): Promise<void> {
    if (!this.isBrowser || firebaseConfig.apiKey.startsWith('PASTE_')) return;
    try {
      const { db, doc, setDoc } = await this.fsApi();
      await setDoc(doc(db, FS_COLL, docId), { ...payload });
    } catch (e) { console.warn('Firestore write failed.', e); }
  }

  // ── Activity Log ──
  private log(action: string, type: ActivityLog['type']): void {
    if (!this.isBrowser) return;
    const logs: ActivityLog[] = this.localLoad(LS_ACTIVITY, []);
    logs.unshift({ id: `${Date.now()}-${Math.random()}`, action, type, timestamp: Date.now() });
    this.localSave(LS_ACTIVITY, logs.slice(0, 100));
  }

  getActivityLog(): ActivityLog[] { return this.localLoad(LS_ACTIVITY, []); }
  clearActivityLog(): void { this.localSave(LS_ACTIVITY, []); }

  // ── Projects ──
  getProjects(): Project[] {
    const { items, changed } = this.repair(this.localLoad(LS_PROJECTS, DEFAULT_PROJECTS));
    if (changed) this.saveProjects(items);
    // Shipped site photos fill in where the stored record has none (not saved back).
    return items.map(withSitePhotos);
  }
  saveProjects(projects: Project[]): void { this.localSave(LS_PROJECTS, projects); this.projects.set(projects.map(withSitePhotos)); this.firestoreSave('projects', projects); }

  addProject(project: Omit<Project, 'id'>): void {
    const list = this.getProjects();
    const id = list.length > 0 ? Math.max(...list.map(p => p.id)) + 1 : 1;
    list.push({ ...project, id });
    this.saveProjects(list);
    this.log(`Added project "${project.title}"`, 'project');
  }

  updateProject(updated: Project): void {
    this.saveProjects(this.getProjects().map(p => p.id === updated.id ? updated : p));
    this.log(`Updated project "${updated.title}"`, 'project');
  }

  deleteProject(id: number): void {
    const item = this.getProjects().find(p => p.id === id);
    this.saveProjects(this.getProjects().filter(p => p.id !== id));
    if (item) this.log(`Deleted project "${item.title}"`, 'project');
  }

  // ── Services ──
  getServices(): Service[] {
    const { items, changed } = this.repair(this.localLoad(LS_SERVICES, DEFAULT_SERVICES));
    if (changed) this.saveServices(items);
    return items.map(withoutWithdrawn);
  }
  saveServices(services: Service[]): void { this.localSave(LS_SERVICES, services); this.services.set(services.map(withoutWithdrawn)); this.firestoreSave('services', services); }

  addService(service: Omit<Service, 'id'>): void {
    const list = this.getServices();
    const id = list.length > 0 ? Math.max(...list.map(s => s.id)) + 1 : 1;
    list.push({ ...service, id });
    this.saveServices(list);
    this.log(`Added service "${service.title}"`, 'service');
  }

  updateService(updated: Service): void {
    this.saveServices(this.getServices().map(s => s.id === updated.id ? updated : s));
    this.log(`Updated service "${updated.title}"`, 'service');
  }

  deleteService(id: number): void {
    const item = this.getServices().find(s => s.id === id);
    this.saveServices(this.getServices().filter(s => s.id !== id));
    if (item) this.log(`Deleted service "${item.title}"`, 'service');
  }

  // ── Team ──
  getTeam(): TeamMember[] {
    const { items, changed } = this.repair(this.localLoad(LS_TEAM, DEFAULT_TEAM));
    if (changed) this.saveTeam(items);
    return items;
  }
  saveTeam(team: TeamMember[]): void { this.localSave(LS_TEAM, team); this.team.set(team); this.firestoreSave('team', team); }

  addTeamMember(member: Omit<TeamMember, 'id'>): void {
    const list = this.getTeam();
    const id = list.length > 0 ? Math.max(...list.map(t => t.id)) + 1 : 1;
    list.push({ ...member, id });
    this.saveTeam(list);
    this.log(`Added team member "${member.name}"`, 'team');
  }

  updateTeamMember(updated: TeamMember): void {
    this.saveTeam(this.getTeam().map(t => t.id === updated.id ? updated : t));
    this.log(`Updated team member "${updated.name}"`, 'team');
  }

  deleteTeamMember(id: number): void {
    const item = this.getTeam().find(t => t.id === id);
    this.saveTeam(this.getTeam().filter(t => t.id !== id));
    if (item) this.log(`Removed team member "${item.name}"`, 'team');
  }

  // ── Certificates ──
  getCertificates(): Certificate[] {
    const { items, changed } = this.repair(this.localLoad(LS_CERTS, DEFAULT_CERTIFICATES));
    if (changed) this.saveCertificates(items);
    return items;
  }
  saveCertificates(certs: Certificate[]): void { this.localSave(LS_CERTS, certs); this.certificates.set(certs); this.firestoreSave('certificates', certs); }

  addCertificate(cert: Omit<Certificate, 'id'>): void {
    const list = this.getCertificates();
    const id = list.length > 0 ? Math.max(...list.map(c => c.id)) + 1 : 1;
    list.push({ ...cert, id });
    this.saveCertificates(list);
    this.log(`Added certificate "${cert.title}"`, 'certificate');
  }

  updateCertificate(updated: Certificate): void {
    this.saveCertificates(this.getCertificates().map(c => c.id === updated.id ? updated : c));
    this.log(`Updated certificate "${updated.title}"`, 'certificate');
  }

  deleteCertificate(id: number): void {
    const item = this.getCertificates().find(c => c.id === id);
    this.saveCertificates(this.getCertificates().filter(c => c.id !== id));
    if (item) this.log(`Deleted certificate "${item.title}"`, 'certificate');
  }

  // ── Home page ──
  getHome(): HomeContent {
    const content = normalizeHome(this.localLoad<unknown>(LS_HOME, DEFAULT_HOME));

    content.transformations = content.transformations.map(t => ({
      ...t,
      beforeSrc: this.rewriteUrl(t.beforeSrc) ?? '',
      afterSrc:  this.rewriteUrl(t.afterSrc) ?? '',
    }));

    return content;
  }

  saveHome(content: HomeContent): void {
    this.localSave(LS_HOME, content);
    this.home.set(content);
    this.firestoreSaveDoc('home', content);
  }

  /** Replaces the featured selection; extra ids beyond the grid are dropped. */
  saveFeaturedProjects(ids: number[]): void {
    this.saveHome({ ...this.getHome(), featuredProjectIds: ids.slice(0, MAX_FEATURED) });
    this.log('Updated the featured projects on the home page', 'home');
  }

  /** The three featured projects, resolved against the current project list. */
  featuredProjects(): Project[] {
    const projects = this.getProjects();
    return this.getHome()
      .featuredProjectIds
      .map(id => projects.find(p => p.id === id))
      .filter((p): p is Project => p !== undefined);
  }

  // ── Home page: client reviews ──
  /** Replaces the whole list — used for reordering. */
  saveTestimonials(testimonials: Testimonial[]): void {
    this.saveHome({ ...this.getHome(), testimonials });
  }

  addTestimonial(testimonial: Omit<Testimonial, 'id'>): void {
    const list = this.getHome().testimonials;
    const id = list.length > 0 ? Math.max(...list.map(t => t.id)) + 1 : 1;
    this.saveTestimonials([...list, { ...testimonial, id }]);
    this.log(`Added client review by "${testimonial.name}"`, 'home');
  }

  updateTestimonial(updated: Testimonial): void {
    this.saveTestimonials(this.getHome().testimonials.map(t => t.id === updated.id ? updated : t));
    this.log(`Updated client review by "${updated.name}"`, 'home');
  }

  deleteTestimonial(id: number): void {
    const item = this.getHome().testimonials.find(t => t.id === id);
    this.saveTestimonials(this.getHome().testimonials.filter(t => t.id !== id));
    if (item) this.log(`Deleted client review by "${item.name}"`, 'home');
  }

  // ── Home page: before & after ──
  saveTransformations(transformations: Transformation[]): void {
    this.saveHome({ ...this.getHome(), transformations: transformations.slice(0, MAX_TRANSFORMATIONS) });
  }

  addTransformation(transformation: Omit<Transformation, 'id'>): void {
    const list = this.getHome().transformations;
    if (list.length >= MAX_TRANSFORMATIONS) return;
    const id = list.length > 0 ? Math.max(...list.map(t => t.id)) + 1 : 1;
    this.saveTransformations([...list, { ...transformation, id }]);
    this.log(`Added before & after "${transformation.caption}"`, 'home');
  }

  updateTransformation(updated: Transformation): void {
    this.saveTransformations(this.getHome().transformations.map(t => t.id === updated.id ? updated : t));
    this.log(`Updated before & after "${updated.caption}"`, 'home');
  }

  deleteTransformation(id: number): void {
    const item = this.getHome().transformations.find(t => t.id === id);
    this.saveTransformations(this.getHome().transformations.filter(t => t.id !== id));
    if (item) this.log(`Deleted before & after "${item.caption}"`, 'home');
  }
}
