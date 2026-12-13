// GET /api/admin/activity — the latest content changes, who made them and when.
import { tx } from '../_lib/db.mjs';
import { handle, json } from '../_lib/http.mjs';
import { requireUser } from '../_lib/auth.mjs';

export const GET = handle(async (request) => {
  const { response } = await requireUser(request);
  if (response) return response;
  const items = await tx((sql) => sql(
    `select h.id, h.doc, h.action, h.changed_at, u.email
       from public.content_history h left join auth.users u on u.id = h.changed_by
      order by h.changed_at desc, h.id desc limit 100`,
  ));
  return json({ items });
});
