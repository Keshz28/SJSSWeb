// GET /api/content — the public site's editable content, one JSON document per section.
// Cached at Vercel's edge for 30 s, so admin edits show up within about half a minute.
import { configured, tx } from './_lib/db.mjs';
import { handle, json } from './_lib/http.mjs';

export const GET = handle(async () => {
  // No database yet: the site keeps using the defaults built into it.
  if (!configured()) return json({ docs: {} });
  const rows = await tx((sql) => sql('select doc, data from public.site_content'));
  return json(
    { docs: Object.fromEntries(rows.map((r) => [r.doc, r.data])) },
    200,
    { 'cache-control': 'public, max-age=0, s-maxage=30, stale-while-revalidate=300' },
  );
});
