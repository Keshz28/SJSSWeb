# Going live: Vercel + Neon

Step-by-step setup for the website, the same way the accounts system is set up.
Everything here is done once. You create the accounts and paste the secrets
yourself; nothing secret goes into git (`.env.local` is ignored).

Allow about 45 minutes.

---

## 1. Neon: create the database

1. <https://console.neon.tech> → **New project**.
   - Name: `sjss-website`
   - Postgres version: **17**
   - Region: **AWS Asia Pacific (Singapore)** (same as Vercel's `sin1`)
   - Leave **Neon Auth** and the **Data API** OFF (the website has its own sign-in
     and its own API; leaving these off means the database has no public door).
2. Project dashboard → **Connect**. Copy two connection strings:
   - With **Connection pooling ON** (the host contains `-pooler`) → `DATABASE_URL`
   - With **Connection pooling OFF** → `DATABASE_URL_UNPOOLED`
3. On your Mac, in the project folder, put them in `.env.local` (replace what is
   there; the file is git-ignored):

   ```
   DATABASE_URL=postgresql://...-pooler....neon.tech/neondb?sslmode=require
   DATABASE_URL_UNPOOLED=postgresql://....neon.tech/neondb?sslmode=require
   ```

   Remove the two `127.0.0.1` lines (`DATABASE_URL` and `DATABASE_POOL_MAX`)
   that were used for local testing.
4. Create the tables and load the current content:

   ```bash
   npm run db:status
   npm run db:migrate
   npm run db:seed
   ```

   `db:migrate` should end with **"Security check passed"**, and `db:seed`
   should tick all five sections.

## 2. Gmail: an app password for the sign-up / reset emails

Same as the accounts system (you can reuse that Gmail account and even the same
app password).

1. Google Account → **Security** → 2-Step Verification must be on.
2. **App passwords** → create one called "SJSS website" → copy the 16 letters.

## 3. Vercel: create the project

1. <https://vercel.com> (same account as the accounts system) → **Add New… →
   Project** → import `Keshz28/SJSSWeb`.
2. Framework preset: **Other**. Leave build settings alone: `vercel.json` sets
   the build command, output folder and Singapore region.
3. **Production branch** is `main` (Settings → Git) once the redesign is merged.
4. Before the first deploy, add **Environment Variables** (Settings →
   Environment Variables), for **Production only** (untick Preview and
   Development: preview builds must never reach the live database or send email):

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | Neon pooled string (step 1) |
   | `DATABASE_URL_UNPOOLED` | Neon direct string (step 1) |
   | `APP_URL` | The site address, e.g. `https://sjssweb.vercel.app` (update when you add a domain) |
   | `ALLOWED_SIGNUP_EMAILS` | Comma-separated staff emails who may have admin accounts |
   | `SMTP_HOST` | `smtp.gmail.com` |
   | `SMTP_PORT` | `465` |
   | `SMTP_USER` | The Gmail address |
   | `SMTP_PASSWORD` | The 16-letter app password (step 2) |
   | `MAIL_FROM` | `SJ Sunrise Website <the Gmail address>` |
   | `AUTH_SECRET` | 64 random characters: run `openssl rand -base64 48` in Terminal and paste the result. Encrypts the two-step sign-in secrets. **Never change it** afterwards, or everyone has to set up their authenticator app again. |
   | `CRON_SECRET` | Another `openssl rand -base64 48`. Lets Vercel's weekly backup job in; nobody else can start it. |

   Mark `DATABASE_URL*`, `SMTP_PASSWORD`, `AUTH_SECRET` and `CRON_SECRET` as **Sensitive**.

   Preview deployments are kept away from the live database by the code as well
   (`api/_lib/db.mjs`): on a preview they only use `PREVIEW_DATABASE_URL`, if you
   ever add one (for example a Neon branch), and otherwise run with the built-in content.

## 4. Vercel Blob: storage for admin uploads

1. Vercel project → **Storage** → **Create** → **Blob** → name `sjss-website-media`,
   region Singapore if offered → **Connect** to this project (all environments).
2. That adds `BLOB_READ_WRITE_TOKEN` automatically. Nothing else to do.

## 5. Deploy and check

1. **Deployments → Redeploy** (so the new settings are picked up), or push to `main`.
2. Open the site and check:
   - Home, Services, Projects, About, Contact all load; videos play.
   - `/about` and other pages load directly (paste the URL, refresh).
   - `/api/content` shows the content as JSON.
3. Admin: go to `/admin/login` → **New staff? Create an account** with an email
   from `ALLOWED_SIGNUP_EMAILS` → click the emailed link → you land in the
   dashboard. Edit something small, check Activity, check the public page
   within 30 seconds. Upload a photo once.
4. Book a test site visit on the home page → it appears in Admin → Bookings →
   mark it *spam*.

If anything fails: Vercel → project → **Logs** shows the API's errors.

### Security features

- **Two-step sign-in is required for every admin.** After the first sign-in you
  are taken to Admin → Security to scan a QR code with Google Authenticator or
  Microsoft Authenticator, and given 10 one-time recovery codes. Nothing else in
  the admin works until that is done.
- **Only the owner can use the admin (single-admin mode).** The first account to
  confirm its email is the owner. After that, sign-up is closed, and any other
  account is refused even with the right password. Keep `ALLOWED_SIGNUP_EMAILS`
  set to just your own email. (To ever allow staff again, add
  `ALLOW_STAFF_ACCOUNTS=on` in Vercel; the Staff accounts section then appears on
  the Security page.)
- **Sessions** end after 7 days, or after 1 day without use.
- **Alerts.** Every sign-in emails you ("new device" when the browser is new). A
  wrong password emails you (at most once an hour). The right password with a wrong
  code sends an **URGENT** email, because it means someone knows your password.
  Every alert has a **lock link**: one click signs every device out and switches the
  password off. To get back in: Forgot password → new password → authenticator code.
- **Sign-in log.** Every sign-in, failed attempt and security change (Security page,
  kept 400 days).
- **Backups need a fresh authenticator code** to download, every time.
- **Backups.** The owner can download a full JSON backup (Security → Backups), and
  every Monday 2am Malaysia time owners are emailed one (Vercel Cron, `vercel.json`).
  To restore: `npm run db:restore -- backup.json` (shows what it will do), then add `--yes`.
- **Content Security Policy.** `vercel.json` lists the only places the site may load
  scripts, styles, images and frames from. `npm run build` fails if Angular's inline
  scripts change; run `npm run csp:update` and commit `vercel.json`. If you add a new
  outside service (analytics, another map, a video host), add its address to the
  policy in `scripts/csp.mjs`, then run `npm run csp:update`.

## 6. Later: your own domain

Any time after launch, with no code change beyond the address:

1. Buy the domain (e.g. from a Malaysian registrar or Cloudflare).
2. Vercel → project → **Settings → Domains** → add it, and follow the DNS
   instructions it shows (usually one `A` record and one `CNAME`). HTTPS is
   automatic. Add both `example.com` and `www.example.com`, with one redirecting
   to the other.
3. Change `APP_URL` in Vercel to the new address and redeploy (email links use it).
4. Update `SITE_URL` in `src/app/shared/site.config.ts` and the JSON-LD block in
   `src/index.html`, then push (this fixes the sitemap and Google's listing).

The old `*.vercel.app` address keeps working.

## 7. Retire Firebase

After the new site has run for a couple of weeks: Firebase console → project
`sjss-website-9229` → Settings → delete project. (Content was copied into
`db/seed/content.json` on 2026-12-13.)
