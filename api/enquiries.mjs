// POST /api/enquiries — saves a booking or quote request before WhatsApp opens.
import { z } from 'zod';
import { tx } from './_lib/db.mjs';
import { clientIp, fail, handle, json, readJson, sameOrigin } from './_lib/http.mjs';
import { throttle } from './_lib/auth.mjs';

const opt = (max) => z.string().trim().max(max).optional().transform((v) => v || null);
const Enquiry = z.object({
  kind: z.enum(['booking', 'quote']),
  name: z.string().trim().min(1).max(120),
  phone: opt(40),
  area: opt(160),
  propertyType: opt(60),
  work: z.array(z.string().trim().min(1).max(120)).max(20).default([]),
  visitDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  visitSlot: z.enum(['morning', 'midday', 'afternoon']).optional(),
  notes: opt(2000),
  lang: z.enum(['en', 'ms']).default('en'),
  // Honeypot: a hidden field people never fill in. Bots that do are quietly ignored.
  website: z.string().optional(),
});

export const POST = handle(async (request) => {
  if (!sameOrigin(request)) return fail(403, 'Not allowed.');
  const e = Enquiry.parse(await readJson(request, 20_000));
  if (e.website) return json({ ok: true });
  if (await throttle(`enquiry:${clientIp(request)}`, 10, 3600))
    return fail(429, 'Too many requests. Please message us on WhatsApp directly.');
  await tx((sql) => sql(
    `insert into public.enquiries(kind, name, phone, area, property_type, work, visit_date, visit_slot, notes, lang)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [e.kind, e.name, e.phone, e.area, e.propertyType, e.work, e.visitDate ?? null, e.visitSlot ?? null, e.notes, e.lang],
  ));
  return json({ ok: true }, 201);
});
