// /api/admin/enquiries — GET: latest bookings and quote requests. PATCH {id, status}: update one.
import { z } from 'zod';
import { tx } from '../_lib/db.mjs';
import { fail, handle, json, readJson, sameOrigin } from '../_lib/http.mjs';
import { requireUser } from '../_lib/auth.mjs';

export const GET = handle(async (request) => {
  const { response } = await requireUser(request);
  if (response) return response;
  const items = await tx((sql) => sql(
    `select e.id, e.kind, e.name, e.phone, e.area, e.property_type, e.work, e.visit_date, e.visit_slot,
            e.notes, e.lang, e.status, e.created_at, e.updated_at, u.email as updated_by
       from public.enquiries e left join auth.users u on u.id = e.updated_by
      order by e.created_at desc limit 300`,
  ));
  return json({ items });
});

const Patch = z.object({ id: z.string().uuid(), status: z.enum(['new', 'contacted', 'booked', 'done', 'spam']) });

export const PATCH = handle(async (request) => {
  if (!sameOrigin(request)) return fail(403, 'Not allowed.');
  const { user, response } = await requireUser(request);
  if (response) return response;
  const { id, status } = Patch.parse(await readJson(request, 2_000));
  const rows = await tx((sql) => sql(
    'update public.enquiries set status = $1, updated_at = now(), updated_by = $2 where id = $3 returning id',
    [status, user.id, id],
  ));
  return rows.length ? json({ ok: true }) : fail(404, 'Not found.');
});
