// GET /api/admin/backup — owner only: downloads a full JSON backup of the site's data.
import { tx } from '../_lib/db.mjs';
import { handle } from '../_lib/http.mjs';
import { logEvent, requireUser } from '../_lib/auth.mjs';
import { backupFileName, buildBackup } from '../_lib/backup.mjs';

export const GET = handle(async (request) => {
  const { user, response } = await requireUser(request, { owner: true });
  if (response) return response;
  const backup = await tx(async (sql) => {
    const b = await buildBackup(sql);
    await logEvent(sql, request, { userId: user.id, email: user.email, event: 'backup_downloaded' });
    return b;
  });
  return new Response(JSON.stringify(backup, null, 1), {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'content-disposition': `attachment; filename="${backupFileName()}"`,
      'cache-control': 'no-store',
    },
  });
});
