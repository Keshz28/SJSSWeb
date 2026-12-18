// POST /api/admin/backup {code} — owner only: downloads a full JSON backup of the site's
// data. The file holds every customer's name and phone number, so a fresh code from the
// authenticator app is required even when already signed in: a stolen session alone
// cannot take the data.
import { z } from 'zod';
import { tx } from '../_lib/db.mjs';
import { fail, handle, readJson, sameOrigin } from '../_lib/http.mjs';
import { logEvent, requireUser, throttle } from '../_lib/auth.mjs';
import { backupFileName, buildBackup } from '../_lib/backup.mjs';
import { decryptSecret, verifyTotp } from '../_lib/totp.mjs';

const Body = z.object({ code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code from your app.') });

export const POST = handle(async (request) => {
  if (!sameOrigin(request)) return fail(403, 'Not allowed.');
  const { user, response } = await requireUser(request, { owner: true });
  if (response) return response;
  const { code } = Body.parse(await readJson(request, 1_000));
  if (await throttle(`2fa-setup:${user.id}`, 10, 900)) return fail(429, 'Too many tries. Please wait 15 minutes.');
  const backup = await tx(async (sql) => {
    const [u] = await sql('select totp_secret, totp_last_step from auth.users where id = $1 and totp_enabled_at is not null', [user.id]);
    const step = u && verifyTotp(decryptSecret(u.totp_secret), code, u.totp_last_step);
    if (step == null) {
      await logEvent(sql, request, { userId: user.id, email: user.email, event: 'backup_code_failed' });
      return null;
    }
    await sql('update auth.users set totp_last_step = $1 where id = $2', [step, user.id]);
    await logEvent(sql, request, { userId: user.id, email: user.email, event: 'backup_downloaded' });
    return buildBackup(sql);
  });
  if (!backup) return fail(400, 'That code is not right. Try the newest code in your app.');
  return new Response(JSON.stringify(backup, null, 1), {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'content-disposition': `attachment; filename="${backupFileName()}"`,
      'cache-control': 'no-store',
    },
  });
});
