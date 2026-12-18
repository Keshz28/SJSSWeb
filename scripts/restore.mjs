// Restores page content and bookings from a backup file made by Admin → Security →
// "Download backup" or the weekly backup email.
//   npm run db:restore -- path/to/sjss-website-backup-2026-12-18.json          (shows what it would do)
//   npm run db:restore -- path/to/sjss-website-backup-2026-12-18.json --yes    (does it)
// Page content is replaced section by section (the current version is kept in history
// first). Bookings are added back if missing; existing ones are left untouched.
// Staff accounts are not restored: people sign up again from the invite list.
import pg from 'pg';
import { readFileSync } from 'node:fs';

const file = process.argv.slice(2).find((a) => !a.startsWith('--'));
const yes = process.argv.includes('--yes');
const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!file || !url) {
  console.error('Usage: npm run db:restore -- <backup.json> [--yes]   (needs DATABASE_URL in .env.local)');
  process.exit(1);
}
const backup = JSON.parse(readFileSync(file, 'utf8'));
if (backup.format !== 'sjss-web-backup/1') { console.error('This is not an SJ Sunrise website backup file.'); process.exit(1); }
console.log(`Backup from ${backup.exportedAt}: ${backup.siteContent.length} content sections, ${backup.enquiries.length} bookings.`);
if (!yes) { console.log('Nothing changed. Add --yes to restore.'); process.exit(0); }

const client = new pg.Client({
  connectionString: url.replace(/([?&]sslmode=)(require|prefer|verify-ca)(?=&|$)/, '$1verify-full'),
});
await client.connect();
try {
  await client.query('begin');
  for (const s of backup.siteContent) {
    await client.query(
      `insert into public.content_history(doc, action, data)
       select doc, 'Before restoring a backup', data from public.site_content where doc = $1`, [s.doc]);
    await client.query(
      `insert into public.site_content(doc, data) values ($1, $2)
       on conflict (doc) do update set data = excluded.data, updated_at = now(), updated_by = null`, [s.doc, s.data]);
  }
  let added = 0;
  for (const e of backup.enquiries) {
    const r = await client.query(
      `insert into public.enquiries(id, kind, name, phone, area, property_type, work, visit_date, visit_slot, notes, lang, status, created_at, updated_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) on conflict (id) do nothing`,
      [e.id, e.kind, e.name, e.phone, e.area, e.property_type, e.work, e.visit_date, e.visit_slot, e.notes, e.lang, e.status, e.created_at, e.updated_at]);
    added += r.rowCount;
  }
  await client.query('commit');
  console.log(`Restored ${backup.siteContent.length} content sections and added ${added} missing bookings.`);
} catch (error) {
  await client.query('rollback');
  console.error(`Restore stopped, nothing changed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await client.end();
}
