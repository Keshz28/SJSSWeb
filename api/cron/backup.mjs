// GET /api/cron/backup — run weekly by Vercel Cron (vercel.json): emails every owner
// a JSON backup of the site's data. Vercel sends "Authorization: Bearer $CRON_SECRET";
// without CRON_SECRET set, this refuses to run at all.
import { timingSafeEqual } from 'node:crypto';
import { tx } from '../_lib/db.mjs';
import { fail, handle, json } from '../_lib/http.mjs';
import { logEvent } from '../_lib/auth.mjs';
import { backupFileName, buildBackup } from '../_lib/backup.mjs';
import { sendNotice } from '../_lib/mail.mjs';

function authorised(request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return false;
  const given = Buffer.from(request.headers.get('authorization') ?? '');
  const want = Buffer.from(`Bearer ${secret}`);
  return given.length === want.length && timingSafeEqual(given, want);
}

export const GET = handle(async (request) => {
  if (!authorised(request)) return fail(401, 'Not allowed.');
  const { backup, owners } = await tx(async (sql) => {
    // 90 days of edit history keeps the email well under Gmail's 25 MB limit;
    // the download button in Admin → Security always has all of it.
    const b = await buildBackup(sql, { historyDays: 90 });
    const o = await sql(`select email from auth.users where role = 'owner' and disabled_at is null and email_confirmed_at is not null`);
    await logEvent(sql, null, { event: 'backup_emailed', detail: { to: o.length } });
    return { backup: b, owners: o.map((r) => r.email) };
  });
  if (!owners.length) return json({ ok: false, reason: 'no owner to send to' });
  await sendNotice({
    to: owners.join(', '),
    subject: `Weekly backup of the SJ Sunrise website (${backup.exportedAt.slice(0, 10)})`,
    lines: [
      'Attached is this week’s backup of the website: all page content, the last 90 days of edits, every booking and enquiry, and the staff list (no passwords).',
      `Bookings in this backup: ${backup.enquiries.length}.`,
      'Keep it somewhere private. It contains customers’ names and phone numbers.',
    ],
    attachments: [{ filename: backupFileName(), content: JSON.stringify(backup), contentType: 'application/json' }],
  });
  return json({ ok: true, sentTo: owners.length });
});
