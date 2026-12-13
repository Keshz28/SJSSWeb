// /api/admin/content — GET: every section, uncached. PUT {doc, data, action}: save one section.
import { z } from 'zod';
import { tx } from '../_lib/db.mjs';
import { fail, handle, json, readJson, sameOrigin } from '../_lib/http.mjs';
import { requireUser } from '../_lib/auth.mjs';
import { parseDoc } from '../_lib/content.mjs';

export const GET = handle(async (request) => {
  const { response } = await requireUser(request);
  if (response) return response;
  const rows = await tx((sql) => sql('select doc, data from public.site_content'));
  return json({ docs: Object.fromEntries(rows.map((r) => [r.doc, r.data])) });
});

const Save = z.object({ doc: z.string(), data: z.unknown(), action: z.string().trim().min(1).max(300) });

export const PUT = handle(async (request) => {
  if (!sameOrigin(request)) return fail(403, 'Not allowed.');
  const { user, response } = await requireUser(request);
  if (response) return response;
  // Projects with long galleries are the largest document; 1 MB is generous.
  const body = Save.parse(await readJson(request, 1_000_000));
  const data = parseDoc(body.doc, body.data);
  const [row] = await tx(async (sql) => {
    await sql(
      `insert into public.content_history(doc, action, data, changed_by) values ($1, $2, $3, $4)`,
      [body.doc, body.action, data, user.id],
    );
    return sql(
      `insert into public.site_content(doc, data, updated_by) values ($1, $2, $3)
       on conflict (doc) do update set data = excluded.data, updated_by = excluded.updated_by, updated_at = now()
       returning updated_at`,
      [body.doc, data, user.id],
    );
  });
  return json({ ok: true, updatedAt: row.updated_at });
});
