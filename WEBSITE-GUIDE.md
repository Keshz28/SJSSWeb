# SJ Sunrise Services — Website Operations Guide

Everything you need to know about how this website works: where each part of the
site lives in the code, where the data is stored, how the admin login works, and
what to change when you want to change something.

Last updated: 2026-12-13 (moved from Firebase to Vercel + Neon Postgres)

---

## 1. The 60-second summary

| Thing | Answer |
|---|---|
| Framework | Angular 21 (standalone components, **zoneless**, SSR + prerender) |
| Language | TypeScript, CSS + **Tailwind CSS v4** utilities (no SCSS) — see §2a |
| Public pages | Home, Services, Projects, About, Contact (+ detail pages) |
| Admin panel | `/admin` — password-protected content editor |
| Login system | The site's own sign-in (`/api/auth/*`), invite-only staff list — see §5 |
| Content database | **Neon Postgres** (Singapore), table `site_content` — see §6 |
| Server code | Small **Vercel Functions** in [`api/`](api/) — see §6a |
| Images & videos | Shipped files in `src/assets/`, plus admin uploads in **Vercel Blob** |
| Contact form + booking | Opens a pre-filled **WhatsApp** message *and* saves a copy to Admin → Bookings |
| Hosting | **Vercel** (same account as the accounts system), region Singapore — see [DEPLOY.md](DEPLOY.md) |
| Domain | ⚠️ Placeholder `https://sjsunriseservices.com` (see §11) |

---

## 2. Project layout

```
SJSSWeb/
├── src/
│   ├── index.html              ← <head>, fonts, favicon, business JSON-LD (Google rich results)
│   ├── styles.css              ← GLOBAL design tokens (all colours live here)
│   ├── main.ts / main.server.ts / server.ts   ← bootstrap + SSR Express server
│   ├── assets/
│   │   ├── Images/             ← every photo, logo, certificate scan
│   │   └── Videos/             ← project videos (compressed, ~130 MB)
│   └── app/
│       ├── app.routes.ts       ← ALL public URLs are defined here
│       ├── app.routes.server.ts← which pages get prerendered to static HTML
│       ├── app.config.ts       ← app-wide providers (SEO + data bootstrap)
│       ├── home/               ← Home page
│       ├── services/           ← Services list + services/service-detail/
│       ├── projects/           ← Projects list + projects/project-detail/
│       ├── about/              ← About / Qualifications page
│       ├── contact/            ← Contact page
│       ├── shared/             ← navbar, footer, WhatsApp button, directives, SEO, config
│       └── admin/              ← the whole admin panel + its services (content, sign-in, upload)
├── public/                     ← copied to site root: favicon.ico, robots.txt, sitemap.xml
├── api/                        ← server code (Vercel Functions), see §6a
│   ├── _lib/                   ← shared helpers: database, passwords, sessions, email, validation
│   ├── content.mjs             ← GET  /api/content  (public site content)
│   ├── enquiries.mjs           ← POST /api/enquiries (bookings + quote requests)
│   ├── auth/[action].mjs       ← /api/auth/login, logout, signup, confirm, forgot, reset, me
│   └── admin/                  ← signed-in only: content, activity, enquiries, upload
├── db/
│   ├── migrations/             ← database tables (SQL), applied by `npm run db:migrate`
│   └── seed/content.json       ← starting content, loaded by `npm run db:seed`
├── scripts/
│   ├── migrate.mjs / seed.mjs  ← database setup
│   ├── dev-api.mjs / dev-db.mjs← run the API and a local Postgres on your Mac
│   ├── generate-sitemap.mjs    ← rebuilds sitemap.xml + robots.txt (runs on `npm run build`)
│   └── compress-media.ps1      ← shrinks the video files (needs ffmpeg installed)
├── .postcssrc.json             ← enables Tailwind CSS (see §2a)
├── vercel.json                 ← hosting settings (build, region, headers, page fallback)
├── .env.example                ← list of settings/secrets; real values live in .env.local and Vercel
└── angular.json / package.json / tsconfig*.json
```

Every component is 3 files with the same name: `.ts` (logic), `.html` (markup),
`.css` (styles for that component only).

---

## 2a. Styling: Tailwind CSS (added 2026-12-10)

Tailwind v4 was added for the redesign. It runs **alongside** the existing CSS;
nothing was converted, so the site looks exactly as before.

| Piece | Where |
|---|---|
| PostCSS plugin config | [.postcssrc.json](.postcssrc.json) — Angular picks it up automatically |
| Tailwind setup + brand theme | Top of [src/styles.css](src/styles.css) (`@import` + `@theme` blocks) |
| Brand tokens (the real values) | Still the `:root` blocks in `src/styles.css` |

**Rules for new work:**

- Write new or rebuilt markup with utility classes in the `.html` file:
  `class="bg-gold text-on-gold font-heading rounded-md shadow-md"`.
- **Only brand colours exist.** Tailwind's default palette is switched off, so
  `text-blue-500` generates nothing. Available colours are the tokens with a
  `--color-` prefix, e.g. `bg-gold`, `text-gold-ink`, `text-ink-muted`,
  `border-rule`, `bg-footer-bg`, `text-adm-ink`. The gold contrast rules in §9
  still apply (`text-gold` on white is wrong; use `text-gold-ink`).
- Fonts: `font-heading` (Montserrat), `font-body` (Open Sans). Radii:
  `rounded-sm|md|lg|pill`. Shadows: `shadow-sm|md|lg`. Page width: `max-w-page`.
- To change a brand colour, edit its `:root` token. Every utility points at the
  token, so the old CSS and the Tailwind classes change together.

**Two things that will confuse you if you don't know them:**

1. **Existing CSS beats Tailwind.** Tailwind's output lives in CSS cascade
   layers; the old CSS is unlayered, and unlayered CSS always wins. If a utility
   "does nothing", an old component rule is styling that element. When you
   migrate a section, delete its old CSS from the component `.css` file.
2. **Preflight (Tailwind's reset) is not loaded.** The old pages depend on
   browser default margins, heading sizes and list bullets. Once every page is
   on utilities, switch the two `@import` lines to a single
   `@import 'tailwindcss';` and remove the old reset in `src/styles.css`.

Tailwind only generates classes it finds written out in full in `src/`, so
never build class names by string concatenation (`'bg-' + colour`); use
`[class.bg-gold]="x"` or full class strings instead.

---

## 3. The public site, section by section

### Global elements (appear on every page)

| Element | File to edit |
|---|---|
| Top navigation bar / logo / mobile menu | [src/app/shared/navbar/navbar.html](src/app/shared/navbar/navbar.html) + `.css` |
| Footer (contact info, links, socials) | [src/app/shared/footer/footer.html](src/app/shared/footer/footer.html) |
| Floating WhatsApp button + back-to-top | [src/app/shared/whatsapp-fab/whatsapp-fab.ts](src/app/shared/whatsapp-fab/whatsapp-fab.ts) |
| Phone, WhatsApp, email, office address | [src/app/shared/site.config.ts](src/app/shared/site.config.ts) → `BUSINESS` |
| Service areas list (Klang Valley districts) | [src/app/shared/site.config.ts](src/app/shared/site.config.ts) → `SERVICE_AREAS` |
| SSM / CIDB registration numbers | [src/app/shared/site.config.ts](src/app/shared/site.config.ts) → `CREDENTIALS` (blank = hidden) |
| All brand colours, fonts, spacing, shadows | [src/styles.css](src/styles.css) (the `:root` token block) |
| Page `<title>` / description for search engines | [src/app/app.routes.ts](src/app/app.routes.ts) → each route's `data.seo` |

> ⚠️ **Never hardcode a colour in a component CSS file.** Add or reuse a
> `--token` in `src/styles.css`. There are ~750 `var()` references relying on this.

### Light / dark mode (added 2026-12-10)

- The sun toggle in the navbar switches between light ("sunrise") and dark ("sunset").
  The first visit follows the device setting; after that the visitor's choice is
  remembered (`localStorage` key `sjss-theme`).
- **How it works:** `<html data-theme="light|dark">`. An inline script in
  [src/index.html](src/index.html) sets it before the first paint (no flash);
  [shared/theme.service.ts](src/app/shared/theme.service.ts) handles changes after that,
  including the circular reveal animation.
- **Colours:** the dark values are the `[data-theme="dark"]` block in
  [src/styles.css](src/styles.css), right under the `:root` tokens. Anything built on tokens
  switches automatically. A hardcoded `#fff` in a component will **not** switch,
  so use `var(--panel)` for card backgrounds.
- The **admin panel always stays light**, because `.admin-shell` pins the light tokens.
- The footer, the temple-altar band and the gold CTA band look the same in both themes, on purpose.

### Home page — `/` (redesigned 2026-12-10, "bold construction")

Files: [home.html](src/app/home/home.html) (markup), [home.ts](src/app/home/home.ts) (data + carousel),
[home.css](src/app/home/home.css) (styles), [home.motion.ts](src/app/home/home.motion.ts) (all scroll animation).

| # | Section | Where to change it |
|---|---|---|
| 1 | **Hero** — "We build better spaces" + a blueprint of Vincent House that draws itself, then tilts and raises its walls as you scroll | Copy in `home.html`; the plan is built from real room sizes in [blueprint/blueprint.ts](src/app/home/blueprint/blueprint.ts) |
| 2 | **Marquee** strip of service names | Pulls live from Services data |
| 3 | **Stats** (10+ years, 200+ projects, 30+ Alamanda, number of trades) | `home.html`, stats section |
| 4 | **Services list** (hover shows a photo) | Live Services data; one-line taglines in `TAGLINES` in `home.ts` |
| 5 | **3D tour + room explorer** | [house-tour/house-tour.ts](src/app/home/house-tour/house-tour.ts) (room → services mapping in `ROOM_WORK`). The 3D scene itself is [public/house/vincent-house.html](public/house/vincent-house.html) |
| 6 | **Recent work** (featured projects) | **Admin → Home Page → Featured Projects** |
| 7 | **Before → After** big slider with tabs | **Admin → Home Page → Before & After** |
| 8 | **Project map** (pins with counts) | `PROJECT_AREAS` in [site.config.ts](src/app/shared/site.config.ts). Coordinates are approximate for now |
| 9 | **How we work** (scrolls sideways on desktop) | `home.html`, process section |
| 10 | **Client reviews** (auto-scrolling) | **Admin → Home Page → Client Reviews** |
| 11 | **Temple altars** band | `home.html`, altar section |
| 12 | **CTA** "Let's build something." | `home.html`, CTA section |

**Animation libraries:** GSAP + ScrollTrigger (animation), Lenis (smooth scrolling, home page
only) and Leaflet (map). They are loaded lazily in the browser by
[shared/motion.ts](src/app/shared/motion.ts), so server rendering never touches them. With
"reduce motion" switched on in the visitor's device settings, nothing moves and every section
shows its finished state.

**The 3D house** is a standalone Three.js page. It loads Three.js from the jsDelivr CDN and runs
in an iframe, which only loads once the visitor scrolls near it. It talks to the site over
`postMessage` (same origin only): the site sends `room` (fly the camera to a room) and
`evening` (dark mode); the house sends `ready` and `room`. The original file is
`~/Downloads/vincent-house-3d.html`. The bridge code is marked
"SJSS website embed bridge" near the end of the copy.

**Map tiles** are OpenStreetMap's public tiles, tinted with CSS. That's fine at small traffic,
but OSM's usage policy discourages heavy use, so switch to a hosted tile service (MapTiler,
Stadia, etc.) before a big launch.

**Prototype:** the standalone mock-up that was approved before this build is in `prototype/`
(open it with the `sjssweb-prototype` preview on port 4300). It's reference only and not part of the site.

### Services — `/services` and `/services/:slug`

- List page: [src/app/services/services.html](src/app/services/services.html)
- Detail page: [src/app/services/service-detail/service-detail.html](src/app/services/service-detail/service-detail.html)
- **The 7 services themselves are database content** → Admin → Services.
- The URL slug is generated from the title, e.g. *"Aircond Services"* (id 6) →
  `/services/aircond-services-6`. Logic in [src/app/shared/slug.ts](src/app/shared/slug.ts).
  **Renaming a service changes its URL.**

Current services: Engineering Jobs, Building Maintenance, Renovation, Plumbing
and Electrical, Cleaning Services & Landscaping, Aircond Services, Temple Altars.

### Projects — `/projects` and `/projects/:slug`

- List page with sticky category filter: [src/app/projects/projects.html](src/app/projects/projects.html)
- Detail page with photo/video gallery: [src/app/projects/project-detail/project-detail.html](src/app/projects/project-detail/project-detail.html)
- **Projects are database content** → Admin → Projects.
- Categories are fixed in code: `Residential | Commercial | Industrial | Temple`
  — see `PROJECT_CATEGORIES` in [data.service.ts:15](src/app/admin/services/data.service.ts#L15).
  Adding a fifth category means editing that line **and** the `ProjectCategory` type.

Current projects: Sari Alamanda (Sungai Choh), Temple, LSH33 Sentul,
M Residence (Rawang), Industrial (Kuala Kubu Bharu), Damansara Intan.

### About / Qualifications — `/about`

File: [src/app/about/about.html](src/app/about/about.html)

Two tabbed areas, both database-driven:
- **Certificates** — filtered by company (`SJ` vs `Sinar`) → Admin → Certificates
- **Directory / team members** — also filtered by company → Admin → Team

### Contact — `/contact`

File: [src/app/contact/contact.html](src/app/contact/contact.html), logic in
[contact.ts](src/app/contact/contact.ts)

| Part | Notes |
|---|---|
| Contact details block | Reads from `BUSINESS` in `site.config.ts` |
| **Enquiry form** | Opens a pre-filled WhatsApp message to `+60 19-377 7755` and saves a copy to Admin → Bookings (see §4). See `sendToWhatsApp()` in [contact.ts](src/app/contact/contact.ts) |
| Service dropdown options | `serviceOptions[]` in [contact.ts:42](src/app/contact/contact.ts#L42) — hardcoded, keep in sync with the real service list manually |
| Google Map | Keyless embed built from the address in `BUSINESS`. No API key needed |
| FAQ accordion | Questions and answers are hardcoded in `contact.html:175+` |

---

## 4. Admin panel

### Where it lives

`https://<your-site>/admin` → redirects to `/admin/login` if not signed in.

Code: [src/app/admin/](src/app/admin/), routes in
[src/app/admin/admin.routes.ts](src/app/admin/admin.routes.ts).

| Admin page | URL | What it edits | File |
|---|---|---|---|
| Login | `/admin/login` (also `/admin/confirm`, `/admin/reset` from email links) | Sign in, create account, forgot password | [login/admin-login.ts](src/app/admin/login/admin-login.ts) |
| Dashboard | `/admin/dashboard` | Counts + shortcuts | [dashboard/](src/app/admin/dashboard/) |
| Bookings | `/admin/bookings` | Site-visit bookings + quote requests from the website; set status | [bookings/admin-bookings.ts](src/app/admin/bookings/admin-bookings.ts) |
| Home Page | `/admin/home` | Featured projects (max 3), client reviews, before/after (max 2) | [home/admin-home.ts](src/app/admin/home/admin-home.ts) |
| Projects | `/admin/projects` | Add/edit/delete projects + galleries | [projects/admin-projects.ts](src/app/admin/projects/admin-projects.ts) |
| Services | `/admin/services` | Add/edit/delete services | [services-mgmt/admin-services.ts](src/app/admin/services-mgmt/admin-services.ts) |
| Certificates | `/admin/certificates` | SSM / CIDB documents per company | [certificates/admin-certificates.ts](src/app/admin/certificates/admin-certificates.ts) |
| Team | `/admin/team` | Staff directory per company | [team/admin-team.ts](src/app/admin/team/admin-team.ts) |
| Activity | `/admin/activity` | Last 100 content changes, with who made them | [activity/admin-activity.ts](src/app/admin/activity/admin-activity.ts) |

Sidebar / shell: [admin-layout/admin-layout.html](src/app/admin/admin-layout/admin-layout.html).

### Uploading photos and videos

Every media field in the admin panel is an **upload box**: click it or drag a
file onto it. The file goes straight from your browser to **Vercel Blob**
storage and the resulting public URL is saved with the content, so the change is
live within about 30 seconds: **no code change, no redeploy**.

- Photos are automatically downscaled to 1920px on the long edge and
  recompressed before upload, so a 6 MB phone photo becomes a few hundred KB.
  PNGs stay PNG (transparency is preserved for logos and scans).
- Videos are uploaded as-is (the browser cannot compress them). Compress large
  phone videos first. Limit: 200 MB per file; JPG/PNG/WebP/GIF/MP4/MOV/WebM only.
- Files land under `uploads/<section>/` in the Blob store, with a random suffix
  so names never clash.
- The URL text box under each upload box stays editable. `/assets/...` paths
  still work.

How it's protected: [api/admin/upload.mjs](api/admin/upload.mjs) checks the
admin's session and hands the browser a short-lived upload permission limited
to those file types and sizes. Nobody else can upload.

**Replacing a file does not delete the old one.** Tidy up occasionally at
Vercel → Storage → your Blob store if space becomes a concern.

### Bookings

Every "Book a free site visit" and every Contact-page quote request opens
WhatsApp as before **and** saves a copy to Admin → Bookings, so an enquiry is
never lost if the visitor doesn't press send in WhatsApp. Mark each one
*contacted*, *booked*, *done* or *spam*; the **Open** filter hides done and spam.
Spam protection: a hidden "honeypot" field, a same-site check, and a limit of
10 enquiries per hour per visitor.

---

## 5. Login: staff accounts

Same design as the accounts system. **Passwords are not in the code or in any
console**: each staff member creates their own, and only a scrambled (scrypt)
version is stored in the database.

- **Who may have an account** is the `ALLOWED_SIGNUP_EMAILS` setting in Vercel
  (comma-separated emails, or `@domain.com` for a whole domain).
- **Add a staff member:** add their email to `ALLOWED_SIGNUP_EMAILS` in Vercel
  (Settings → Environment Variables), redeploy, then they go to `/admin/login` →
  *New staff? Create an account*, choose a password, and click the link in the
  confirmation email.
- **Remove a staff member:** delete their email from `ALLOWED_SIGNUP_EMAILS` and
  redeploy. Their access stops on their next click, even if they're signed in.
- **Forgot password:** `/admin/login` → *Forgot password?* emails a link valid for
  1 hour. Setting a new password signs out every other device.
- Sessions last 30 days, or end after 7 days without use. Sign-in locks for
  15 minutes after 10 wrong passwords.
- Emails are sent through Gmail (an *app password* in the `SMTP_*` settings).

Code: [api/auth/[action].mjs](api/auth/[action].mjs),
[api/_lib/auth.mjs](api/_lib/auth.mjs),
[auth.service.ts](src/app/admin/services/auth.service.ts),
[auth.guard.ts](src/app/admin/guards/auth.guard.ts).

---

## 6. Where the data is stored

### 1. Neon Postgres (the real database)

One Neon project (Postgres 17, Singapore). Tables, created by
[db/migrations/](db/migrations/):

| Table | What's in it |
|---|---|
| `site_content` | 5 rows (`projects`, `services`, `team`, `certificates`, `home`), each one JSON document, same shape as before |
| `content_history` | A copy of every save: what changed, who, when (feeds Admin → Activity; also your undo history) |
| `enquiries` | Bookings and quote requests from the website |
| `auth.users`, `auth.sessions`, `auth.email_tokens`, `auth.rate_limits` | Staff accounts and sign-in |

Every save is checked against the expected shape before it is written
([api/_lib/content.mjs](api/_lib/content.mjs)), so a bad save cannot break the
public site. The database is only reachable through the API: row-level security
is on for every table and `npm run db:migrate` checks this every time.

You can look at the data in the Neon console → Tables.

### 2. Browser localStorage (a cache)

Keys: `sjss_projects`, `sjss_services`, `sjss_team`, `sjss_certificates`,
`sjss_home`. On load the site fetches `/api/content` and caches it here, which
makes navigation instant. The public API response is cached by Vercel for 30
seconds, so an admin edit reaches visitors within about half a minute.

### 3. Hardcoded defaults in the code (the safety net)

`DEFAULT_PROJECTS`, `DEFAULT_SERVICES`, `DEFAULT_TEAM`, `DEFAULT_CERTIFICATES`,
`DEFAULT_HOME` in
[src/app/admin/services/data.service.ts](src/app/admin/services/data.service.ts).
They're what the prerendered HTML is built from and what shows if the database
is unreachable. **Editing them alone does not change the live site**: the
database copy wins once it loads.

### 4. Images and videos

The database only ever stores a **URL string**:

| Kind | Looks like | Where it lives | How to add |
|---|---|---|---|
| Bundled asset | `/assets/Images/temple_img.jpg` | `src/assets/`, committed to git | Copy the file in, push |
| Uploaded file | `https://….public.blob.vercel-storage.com/uploads/…` | Vercel Blob | Admin panel upload box |

`src/assets/Images/main/` holds the structural section images written straight
into the templates (hero, page banners); change those by replacing the file.

### 6a. The API (Vercel Functions)

Plain JavaScript files in [api/](api/); each takes a web request and returns a
response. They run in Singapore next to the database.

| Endpoint | Who | What |
|---|---|---|
| `GET /api/content` | Anyone | All site content (cached 30 s) |
| `POST /api/enquiries` | Anyone (same site, throttled) | Save a booking / quote request |
| `/api/auth/*` | Anyone | Sign in, sign up (staff list only), confirm, forgot, reset, sign out |
| `/api/admin/content` | Signed-in staff | Read / save a section |
| `/api/admin/activity` | Signed-in staff | Change history |
| `/api/admin/enquiries` | Signed-in staff | List bookings, change status |
| `/api/admin/upload` | Signed-in staff | Permission to upload to Blob |

---

## 7. "I want to change X" — quick lookup

| I want to… | Do this |
|---|---|
| Add/edit/delete a project or service | Admin panel → Projects / Services |
| Change which 3 projects are featured on the home page | Admin → Home Page → Featured Projects |
| Add a customer review | Admin → Home Page → Client Reviews |
| Add a before/after pair | Admin → Home Page → Before & After (max 2) |
| Add a staff member to the directory | Admin → Team |
| Give someone admin access | Add their email to `ALLOWED_SIGNUP_EMAILS` in Vercel (see §5) |
| See booking requests | Admin → Bookings |
| Upload a certificate scan | Admin panel → Certificates → drop the file on the upload box |
| Add a photo or video anywhere | Drag it onto the upload box in the relevant admin form |
| Undo a bad edit | Neon console → `content_history` has every previous version; copy the `data` back into `site_content` (or ask a developer) |
| Change the phone number, email or address | [src/app/shared/site.config.ts](src/app/shared/site.config.ts) → `BUSINESS`, **and** the JSON-LD block in [src/index.html](src/index.html) |
| Change the WhatsApp number | `BUSINESS.whatsapp` in `site.config.ts`, `whatsappNumber` in [contact.ts](src/app/contact/contact.ts), and the FAB component |
| Change hero headline or any marketing copy | The relevant `*.html` file (see §3) |
| Change a Bahasa Malaysia translation | [src/app/shared/i18n/ms.ts](src/app/shared/i18n/ms.ts) |
| Change the project map pins | `PROJECT_AREAS` in [site.config.ts](src/app/shared/site.config.ts) |
| Change a colour | `:root` tokens in [src/styles.css](src/styles.css) — never in a component CSS |
| Add a new page | Create a component folder, add a route in [app.routes.ts](src/app/app.routes.ts), add nav links in navbar and footer |
| Change page titles / Google descriptions | `data.seo` on each route in [app.routes.ts](src/app/app.routes.ts) |
| Add a project category | `ProjectCategory` + `PROJECT_CATEGORIES` in data.service.ts **and** the list in [api/_lib/content.mjs](api/_lib/content.mjs) |
| Change the database tables | Add a new file in `db/migrations/` (never edit an applied one), then `npm run db:migrate` |

---

## 8. Running and building

```bash
npm install          # first time only
npm start            # website at http://localhost:4200 (sends /api to :3001)
npm run build        # regenerates sitemap, then production build into dist/
```

To use the admin locally you also need the API and a database. Two extra
terminals:

```bash
npm run dev:db       # local Postgres (PGlite) on 127.0.0.1:5433, data in .pglite/
npm run dev:api      # API functions on http://localhost:3001
```

with `.env.local` pointing at the local database (see `.env.example`), then once:
`npm run db:migrate` and `npm run db:seed`. Without SMTP settings, sign-up and
reset links are printed in the `dev:api` terminal instead of emailed.

Database commands (use the Neon strings in `.env.local` for the real database):

```bash
npm run db:status    # what's applied / pending, changes nothing
npm run db:migrate   # apply new migrations, then run the security check
npm run db:seed      # fill EMPTY sections from db/seed/content.json (never overwrites)
```

### Prerendering
Every public page is prerendered to static HTML (18 routes), including one page
per default service and project. The admin is browser-only (it depends on the
signed-in session). Items added later via the admin have no static file; Vercel
serves the app shell and they render in the browser.

---

## 9. Notable technical gotchas

1. **Zoneless Angular.** There is no `zone.js`. Any state changed *after an
   `await`* **must** be a `signal()`, or the screen won't update. For forms use
   `[ngModel]="sig()" (ngModelChange)="sig.set($event)"`.
2. **Saves describe themselves.** `DataService` sends each save with the text
   from its `log()` call (e.g. *Updated service "Renovation"*), which is what
   Admin → Activity shows. Keep calling `log()` right after a save.
3. **Self-healing asset paths.** `ASSET_REWRITES` and `DEAD_ASSETS` in
   `data.service.ts` fix old broken image paths when content is read.
4. **Content shape is enforced twice**: TypeScript interfaces in
   `data.service.ts` and the server check in `api/_lib/content.mjs`. A new field
   must be added to both, or the server will drop it on save.
5. **Caps are enforced in code**: 3 featured projects, 2 before/after pairs.
6. **Gold `#C8A84A` is a surface colour, never text on white** (2.3:1 contrast).
   Use `--gold-ink` for gold-toned text.
7. **PGlite (local database) serves one connection at a time**, which is why
   `.env.local` sets `DATABASE_POOL_MAX=1`. Neon has no such limit.

---

## 10. Accounts and external services

| Service | What it's for | Where to manage |
|---|---|---|
| **Vercel** (same account as the accounts system) | Hosting, API functions, Blob uploads, settings/secrets | <https://vercel.com/dashboard> |
| **Neon** | Postgres database (Singapore) | <https://console.neon.tech> |
| **Gmail app password** | Sends sign-up and reset emails | Google Account → Security → App passwords |
| **Google Fonts** | Fonts | No account |
| **Google Maps** | Office map on Contact page | No account, no API key |
| **WhatsApp** (`+60 19-377 7755`) | Receives every enquiry | The phone itself |
| **GitHub** | Source code (`main` branch deploys) | <https://github.com/Keshz28/SJSSWeb> |

The old Firebase project (`sjss-website-9229`) is no longer used by the code.
Keep it until the new site has been live for a while, then delete it.

---

## 11. Outstanding items / known gaps

1. **Domain.** Until you buy one, the site lives at its `*.vercel.app` address.
   When you do: add it in Vercel → Domains, then update `SITE_URL` in
   [site.config.ts](src/app/shared/site.config.ts), the JSON-LD in
   [src/index.html](src/index.html), and the `APP_URL` setting in Vercel. See
   [DEPLOY.md](DEPLOY.md) §6.
2. **Vercel plan.** The free Hobby plan is for non-commercial use; a business
   site should be on Pro (about USD 20/month), as for the accounts system.
3. **Uploaded files are never deleted** when replaced (see §4).
4. **SSM / CIDB numbers are blank**; the panel stays hidden until filled in.
5. **Certificates 2 and 3** still show the issuing body's logo, not the scan.

---

## 12. Emergency / recovery notes

- **Locked out of admin:** `/admin/login` → *Forgot password?*. If email isn't
  arriving, check the `SMTP_*` settings in Vercel and the function logs.
- **Someone's access must stop now:** remove their email from
  `ALLOWED_SIGNUP_EMAILS` and redeploy.
- **A bad edit went live:** the previous version is in `content_history` (Neon
  console). Copy its `data` back into the matching `site_content` row.
- **Content vanished entirely:** `npm run db:seed` refills empty sections from
  `db/seed/content.json`; `--force` replaces everything (old copies are kept in
  `content_history`).
- **Everything renders but nothing saves:** the red bar at the top of the admin
  says why. Usually an expired sign-in (refresh) or a database problem (Vercel →
  project → Logs).
- **Site is fine but images are broken:** the file isn't in `src/assets/` or the
  path casing is wrong (Vercel is case-sensitive, macOS isn't).
