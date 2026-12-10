# SJ Sunrise Services — Website Operations Guide

Everything you need to know about how this website works: where each part of the
site lives in the code, where the data is stored, how the admin login works, and
what to change when you want to change something.

Last updated: 2026-08-03

---

## 1. The 60-second summary

| Thing | Answer |
|---|---|
| Framework | Angular 21 (standalone components, **zoneless**, SSR + prerender) |
| Language | TypeScript, CSS + **Tailwind CSS v4** utilities (no SCSS) — see §2a |
| Public pages | Home, Services, Projects, About, Contact (+ detail pages) |
| Admin panel | `/admin` — password-protected content editor |
| Login system | **Firebase Authentication** (project `sjss-website-9229`) |
| Content database | **Firebase Firestore**, named database `sjrenovation9229`, collection `sjss_data` |
| Images & videos | **Files inside the repo** at `src/assets/` — NOT in the database |
| Contact form | No backend — it opens a pre-filled **WhatsApp** message |
| Hosting | ⚠️ Not configured yet (see §11) |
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
│   │   └── Videos/             ← project videos + Landing_Page/ hero clips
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
│       └── admin/              ← the whole admin panel + Firebase services
├── public/                     ← copied to site root: favicon.ico, robots.txt, sitemap.xml
├── scripts/
│   ├── generate-sitemap.mjs    ← rebuilds sitemap.xml + robots.txt (runs on `npm run build`)
│   └── compress-media.ps1      ← shrinks the video files (needs ffmpeg installed)
├── .postcssrc.json             ← enables Tailwind CSS (see §2a)
├── firestore.rules             ← database security rules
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
| **Enquiry form** | ⚠️ **There is no server and no email.** Submitting builds a formatted message and opens `https://wa.me/60193777755?text=...`. Nothing is saved anywhere. See `sendToWhatsApp()` in [contact.ts:80](src/app/contact/contact.ts#L80) |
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
| Login | `/admin/login` | — | [login/admin-login.ts](src/app/admin/login/admin-login.ts) |
| Dashboard | `/admin/dashboard` | Counts + shortcuts | [dashboard/](src/app/admin/dashboard/) |
| Home Page | `/admin/home` | Featured projects (max 3), client reviews, before/after (max 2) | [home/admin-home.ts](src/app/admin/home/admin-home.ts) |
| Projects | `/admin/projects` | Add/edit/delete projects + galleries | [projects/admin-projects.ts](src/app/admin/projects/admin-projects.ts) |
| Services | `/admin/services` | Add/edit/delete services | [services-mgmt/admin-services.ts](src/app/admin/services-mgmt/admin-services.ts) |
| Certificates | `/admin/certificates` | SSM / CIDB documents per company | [certificates/admin-certificates.ts](src/app/admin/certificates/admin-certificates.ts) |
| Team | `/admin/team` | Staff directory per company | [team/admin-team.ts](src/app/admin/team/admin-team.ts) |
| Activity | `/admin/activity` | Change log (see caveat below) | [activity/admin-activity.ts](src/app/admin/activity/admin-activity.ts) |

Sidebar / shell: [admin-layout/admin-layout.html](src/app/admin/admin-layout/admin-layout.html).

### Uploading photos and videos

Every media field in the admin panel is an **upload box**: click it or drag a
file onto it. The file goes to Firebase Storage and the resulting public URL is
saved into the database, so the change is live immediately — **no code change,
no redeploy**.

- Photos are automatically downscaled to 1920px on the long edge and
  recompressed before upload, so a 6 MB phone photo becomes a few hundred KB.
  PNGs stay PNG (transparency is preserved for logos and scans); everything
  else is saved as JPEG.
- Videos are uploaded as-is — the browser cannot compress them. Run them through
  `scripts/compress-media.ps1` first if they are large.
- Files land under `uploads/<section>/` in the bucket
  (`projects`, `services`, `team`, `certificates`, `before-after`).
- The URL text box under each upload box stays editable. Existing
  `/assets/Images/...` paths still work, and you can paste a URL from anywhere.

**Requirements:** Cloud Storage must be enabled in the Firebase console, and
[storage.rules](storage.rules) must be published. Uploads are only allowed for a
signed-in admin; reads are public.

#### One-time: enabling Cloud Storage

1. Firebase Console → **Build → Storage → Get started**.
2. **Bucket options:** keep **No-cost location** selected. The only no-cost
   regions are in the US; `US-EAST1` is fine. Picking **All locations** (which
   would allow Singapore) requires the paid Blaze plan and is not worth it here.
   ⚠️ A bucket's location is permanent — moving it later means a new bucket.
3. **Security rules:** choose **Start in production mode** (locked down). The
   rules get replaced in the next step anyway.
4. Go to the **Rules** tab, paste the contents of [storage.rules](storage.rules),
   and press **Publish**.
5. Verify with the `curl` below — it should now return `403` instead of `404`.

No code change or redeploy is needed: `storageBucket` is already set in
[firebase.config.ts](src/app/admin/services/firebase.config.ts).

**Billing:** Cloud Storage requires the **Blaze (pay-as-you-go)** plan — a card
on file. The "No-cost location" choice in the setup dialog refers only to the
bucket's *region*; it does not make the product free on Spark. On Blaze there is
a standing free allowance (several GB stored, a large monthly download quota)
that a site this size stays inside, so the realistic bill is zero — but it is
metered, not capped. Set a budget alert at Google Cloud Console → Billing →
Budgets & alerts.

⚠️ An ad blocker will make the Firebase console fail with "An unknown error
occurred" instead of showing the upgrade prompt. Disable it for
`console.firebase.google.com` before troubleshooting anything else.

**Videos** are what would actually consume the allowance. Keep large videos in
`src/assets/Videos/` (bundled with the site, costs nothing) rather than
uploading them through the admin panel.

**Latency trade-off:** a US bucket means Malaysian visitors fetch uploaded
photos from the US East coast. Automatic downscaling keeps this unnoticeable for
photos. If it ever matters, the fix is a CDN in front of the bucket, not a
different region.

**If an upload fails, check the bucket exists first:**

```bash
curl -s -o /dev/null -w "%{http_code}\n" \
  "https://firebasestorage.googleapis.com/v0/b/sjss-website-9229.firebasestorage.app/o?maxResults=1"
```

`404` = Cloud Storage has never been enabled (Console → Build → Storage → Get
started). `403` = the bucket exists and the rules are doing their job — the
problem is elsewhere. Uploads give up after ~25 seconds with an explanatory
message rather than hanging; the Firebase SDK's own default is a silent
10-minute retry, which is why this is deliberately overridden in
[upload.service.ts](src/app/admin/services/upload.service.ts).

**Replacing a file does not delete the old one.** The old upload stays in the
bucket, unreferenced. Tidy up occasionally at Firebase Console → Storage if
space becomes a concern.

### ⚠️ The Activity log is per-browser only

The change log is stored in `localStorage` under `sjss_activity_log`. It is
**not** synced to Firestore, so it only shows changes made from the browser
you're currently sitting at, and clearing browser data erases it.

---

## 5. Login: where the username and password come from

**They are not in the code.** They live in the Firebase Console.

- Firebase project: **`sjss-website-9229`**
- Console: <https://console.firebase.google.com/project/sjss-website-9229>
- Section: **Authentication → Users**
- Sign-in method: **Email/Password** (already enabled)
- Existing admin account: **`surasesukesh@gmail.com`**

### How to change the password
Firebase Console → Authentication → Users → hover the account → ⋮ → **Reset
password** (sends an email) or **Edit user** to set one directly.

### How to add another admin
Firebase Console → Authentication → Users → **Add user** → enter email +
password. Any account that exists there can sign in to `/admin` and edit
content — there are no roles or permission levels.

### How to remove an admin
Delete that user in the Firebase Console. Their access stops immediately.

Relevant code: [src/app/admin/services/auth.service.ts](src/app/admin/services/auth.service.ts)
(sign-in, session persistence, error messages) and
[src/app/admin/guards/auth.guard.ts](src/app/admin/guards/auth.guard.ts) (blocks
admin routes when signed out). Sessions persist in the browser
(`browserLocalPersistence`), so you stay signed in across refreshes.

---

## 6. Where the data is stored

There are **three** places, in this order of authority:

### 1. Firestore (the real database)

- Firebase project: `sjss-website-9229`
- **Database name: `sjrenovation9229`** — ⚠️ NOT `(default)`. This is a common
  trap: if code calls `getFirestore(app)` without passing the database ID, every
  read and write silently fails. The ID is exported as `FIRESTORE_DATABASE_ID`
  in [firebase.config.ts](src/app/admin/services/firebase.config.ts).
- Collection: **`sjss_data`**, with exactly 5 documents:

| Document | Shape | Feeds |
|---|---|---|
| `sjss_data/projects` | `{ items: Project[] }` | Projects page + detail pages |
| `sjss_data/services` | `{ items: Service[] }` | Services page + detail pages |
| `sjss_data/team` | `{ items: TeamMember[] }` | About → Directory |
| `sjss_data/certificates` | `{ items: Certificate[] }` | About → Certificates |
| `sjss_data/home` | `{ featuredProjectIds, testimonials, transformations }` | Home page sections 6–8 |

You can view and hand-edit these at Firebase Console → Firestore Database (pick
the `sjrenovation9229` database from the dropdown).

**Security rules** — [firestore.rules](firestore.rules): anyone may **read**
(the public site needs this), only a signed-in Firebase user may **write**.
To change them, edit the file and either paste into the Console → Rules tab, or
run `firebase deploy --only firestore:rules`.

### 2. Browser localStorage (a cache)

Keys: `sjss_projects`, `sjss_services`, `sjss_team`, `sjss_certificates`,
`sjss_home`, `sjss_activity_log`.

On load, the site reads Firestore and writes the result into localStorage; the
page then renders from localStorage. This makes navigation instant, but means a
visitor can be looking at a slightly stale copy until their next load. If content
looks wrong in your browser but right in the database, clear site data.

### 3. Hardcoded defaults in the code (the safety net)

`DEFAULT_PROJECTS`, `DEFAULT_SERVICES`, `DEFAULT_TEAM`, `DEFAULT_CERTIFICATES`,
`DEFAULT_HOME` at the top of
[src/app/admin/services/data.service.ts](src/app/admin/services/data.service.ts#L98).

These are what a brand-new visitor sees before Firestore responds, what gets
seeded into an empty database, and what the prerendered static HTML is built
from. **Editing them alone does not change the live site** — the Firestore copy
wins once it loads. To truly change content, use the admin panel.

### 4. Images and videos — two places

Whatever the source, the database only ever stores a **URL string**. There are
two kinds:

| Kind | Looks like | Where it lives | How to add |
|---|---|---|---|
| Bundled asset | `/assets/Images/temple_img.jpg` | `src/assets/`, committed to git | Copy the file in, redeploy |
| Uploaded file | `https://firebasestorage.googleapis.com/...` | Firebase Storage bucket `sjss-website-9229.firebasestorage.app` | Admin panel upload box (see §4) |

Both render identically on the public site. The original ~28 images and ~25
videos are bundled assets (the videos are large — roughly 330 MB uncompressed;
`scripts/compress-media.ps1` can shrink them once ffmpeg is installed). Anything
added from the admin panel from now on is an upload.

**`src/assets/Images/main/` is deliberately not database-driven.** It holds the
structural section images written straight into the templates — the home hero
still and the four page-header banners (services, projects, about, contact).
They ship with the code so a cold visit is never missing a main image, and they
are referenced from the `.html` files, not from Firestore. To change one,
replace the file and redeploy; there is no admin upload box for them.

**Security rules** — [storage.rules](storage.rules): public read, signed-in
admin write, capped at 200 MB per file and restricted to image and video
content types. Deploy with `firebase deploy --only storage` or paste into
Console → Storage → Rules.

---

## 7. "I want to change X" — quick lookup

| I want to… | Do this |
|---|---|
| Add/edit/delete a project or service | Admin panel → Projects / Services |
| Change which 3 projects are featured on the home page | Admin → Home Page → Featured Projects |
| Add a customer review | Admin → Home Page → Client Reviews |
| Add a before/after pair | Admin → Home Page → Before & After (max 2) |
| Add a staff member | Admin → Team |
| Upload a certificate scan | Admin panel → Certificates → drop the file on the upload box |
| Add a photo or video anywhere | Drag it onto the upload box in the relevant admin form — it goes to Firebase Storage, no redeploy |
| Change the phone number, email or address | [src/app/shared/site.config.ts](src/app/shared/site.config.ts) → `BUSINESS`, **and** the JSON-LD block in [src/index.html](src/index.html) |
| Change the WhatsApp number | `BUSINESS.whatsapp` in `site.config.ts`, `whatsappNumber` in [contact.ts:19](src/app/contact/contact.ts#L19), and the FAB component |
| Change hero headline or any marketing copy | The relevant `*.html` file (see §3) |
| Change the project map pins | `PROJECT_AREAS` in [site.config.ts](src/app/shared/site.config.ts) |
| Change a dark-mode colour | `[data-theme="dark"]` block in [src/styles.css](src/styles.css) |
| Change a colour | `:root` tokens in [src/styles.css](src/styles.css) — never in a component CSS. Tailwind classes follow automatically (§2a) |
| Change fonts | `<link>` tags in [src/index.html](src/index.html) (new design: Archivo + JetBrains Mono via `--font-display` / `--font-mono`; Montserrat/Open Sans still used by inner pages until they're redesigned) (do **not** use `@import` in CSS — it blocks first paint) |
| Add a new page | Create a component folder, add a route in [app.routes.ts](src/app/app.routes.ts), add a nav link in [navbar.html](src/app/shared/navbar/navbar.html) and [footer.html](src/app/shared/footer/footer.html) |
| Change page titles / Google descriptions | `data.seo` on each route in [app.routes.ts](src/app/app.routes.ts) |
| Add a project category | `ProjectCategory` type + `PROJECT_CATEGORIES` in [data.service.ts:13](src/app/admin/services/data.service.ts#L13) |
| Change FAQ questions | [contact.html](src/app/contact/contact.html) from line 175 |
| Reset the admin password | Firebase Console → Authentication → Users |

---

## 8. Running and building

```bash
npm install          # first time only
npm start            # dev server at http://localhost:4200
npm run build        # regenerates sitemap, then production build into dist/
npm test             # unit tests (Vitest)
```

`npm run build` output goes to `dist/SJSSWeb/` with two folders:
- `browser/` — static files + prerendered HTML
- `server/server.mjs` — the Node/Express SSR server (`npm run serve:ssr:SJSSWeb`)

**A production build needs internet access** (Angular inlines Google Fonts at
build time).

### Prerendering
[app.routes.server.ts](src/app/app.routes.server.ts) prerenders every page to
static HTML, including one page per default service and project (26 routes
total). Items you add later via the admin panel are **not** prerendered — they
are rendered on request instead, so they still work, just without a static file.

---

## 9. Notable technical gotchas

These will bite whoever works on this next:

1. **Zoneless Angular.** There is no `zone.js`. Any state changed *after an
   `await`*, in a `setTimeout`, or in a subscription callback **must** be a
   `signal()`, or the screen simply won't update. For two-way form binding to a
   signal use `[ngModel]="sig()" (ngModelChange)="sig.set($event)"` — not
   `[(ngModel)]="sig"`.
2. **Named Firestore database.** Always pass `FIRESTORE_DATABASE_ID` to
   `getFirestore()`. Forgetting it targets `(default)`, which doesn't exist.
3. **Firestore SDK is dynamically imported** on purpose (`fsApi()` in
   `data.service.ts`) — it keeps ~1.8 MB out of the initial bundle. Don't convert
   it to a static top-level import.
4. **Self-healing asset paths.** `ASSET_REWRITES` and `DEAD_ASSETS` in
   `data.service.ts` silently fix old broken image paths stored in the database.
   If you rename an asset, add a rewrite entry rather than expecting stored
   records to update themselves.
5. **The Firebase API key in `firebase.config.ts` is not a secret.** Firebase web
   keys are public by design; the real protection is `firestore.rules`. Don't
   panic that it's committed — but do keep the rules correct.
6. **Caps are enforced in code**: 3 featured projects (`MAX_FEATURED`), 2
   before/after pairs (`MAX_TRANSFORMATIONS`), 3 reviews visible at a time
   (`REVIEWS_PER_VIEW`). Changing the number means changing the constant *and*
   checking the grid CSS.
7. **Gold `#C8A84A` is a surface colour, never text on white** (2.3:1 contrast).
   Use `--gold-ink` (`#8A6526`) for gold-toned text, and `--on-gold` (`#1C1C1C`)
   for text sitting on a gold fill.

---

## 10. Accounts and external services

| Service | What it's for | Where to manage |
|---|---|---|
| **Firebase** (`sjss-website-9229`) | Admin login + content database + media storage | <https://console.firebase.google.com/project/sjss-website-9229> |
| **Google Fonts** | Montserrat + Open Sans | No account — loaded from `index.html` |
| **Google Maps** | Office map on Contact page | No account, no API key (keyless embed URL) |
| **WhatsApp** (`+60 19-377 7755`) | Receives every contact-form enquiry | The phone itself |
| **GitHub** | Source code (`main` branch) | The repository |
| Analytics | `measurementId: G-XXRE3DZ35E` is present in the Firebase config but **Google Analytics is not actually initialised in the code** | Would need `firebase/analytics` wiring to work |

---

## 11. Outstanding items / known gaps

These are real and worth acting on:

1. **No hosting configured.** There is no `firebase.json`, no Vercel/Netlify
   config, no CI. The site builds locally but nothing deploys it. Because the
   build produces an SSR Node server, hosting needs either a Node host
   (Firebase App Hosting, Render, Railway, a VPS) or a switch to fully static
   output.
2. **Domain is a placeholder.** `SITE_URL` in
   [src/app/shared/site.config.ts](src/app/shared/site.config.ts) is
   `https://sjsunriseservices.com`. It also appears hardcoded in the JSON-LD
   block of [src/index.html](src/index.html). Update **both** once the real
   domain is registered, then re-run `npm run build` to regenerate the sitemap.
3. **Contact form enquiries are not recorded anywhere.** If the WhatsApp message
   isn't sent (popup blocked, WhatsApp not installed), the enquiry is lost. A
   real form backend would be the single biggest functional improvement.
4. **Uploaded files are never deleted.** Replacing a photo leaves the previous
   one orphaned in the Storage bucket. Harmless, but it accumulates — see §4.
5. **SSM / CIDB numbers are blank** in `CREDENTIALS` and the panel stays hidden
   until they're filled in. This was a deliberate decision, not an oversight.
6. **Certificates 2 and 3** (Sinar CIDB, SJ SSM) still show the issuing body's
   logo instead of the real scanned document.
7. **Videos are uncompressed** (~330 MB). Run `scripts/compress-media.ps1` after
   installing ffmpeg; originals are backed up to `src/assets/_originals` (gitignored).
8. **Activity log is browser-local**, not a real audit trail (see §4).
9. **Admin pages are prerendered too** (`/admin/*` appears in
   `prerendered-routes.json`). They're harmless static shells — the guard runs
   client-side and the database rules are the real protection — but they should
   ideally be excluded from prerendering and from the sitemap.

---

## 12. Emergency / recovery notes

- **Locked out of admin:** reset the password in the Firebase Console. Console
  access is via the Google account that owns the Firebase project.
- **Content vanished or looks wrong:** check Firebase Console → Firestore →
  `sjrenovation9229` → `sjss_data`. That is the source of truth. If a document
  is deleted, the next signed-in admin visit re-seeds it from the code defaults.
- **A visitor reports stale content:** their localStorage cache. Hard refresh or
  clear site data.
- **Everything renders but nothing saves:** almost always the Firestore rules or
  the named-database ID. Check the browser console for `Firestore unavailable`.
- **Site is fine but images are broken:** the file isn't in `src/assets/` or
  wasn't included in the last deploy. Check the path casing — Linux hosts are
  case-sensitive even though Windows isn't.
