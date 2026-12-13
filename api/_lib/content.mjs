// Shapes of the five content documents, checked before anything is written.
// They mirror the interfaces in src/app/admin/services/data.service.ts.
import { z } from 'zod';

/** Site paths (/assets/...) or https URLs (Vercel Blob uploads). Never javascript: or data:. */
const url = z.string().max(2000).refine((v) => v === '' || v.startsWith('/') || /^https:\/\//.test(v), 'Bad URL');
const text = (max) => z.string().max(max);
const id = z.number().int().nonnegative();
const media = z.object({ type: z.enum(['image', 'video']), url });
const company = z.enum(['SJ', 'Sinar']);

const project = z.object({
  id, title: text(200), thumb: url, description: text(4000), gallery: z.array(media).max(80),
  category: z.enum(['Residential', 'Commercial', 'Industrial', 'Temple']).optional(),
});
const service = z.object({ id, title: text(200), image: url, description: text(4000), galleryImage: url });
const member = z.object({ id, name: text(200), thumb: url, role: text(200), phone: text(60), email: text(320), company });
const certificate = z.object({ id, title: text(200), thumb: url, description: text(4000), gallery: z.array(media).max(80), company });
const home = z.object({
  featuredProjectIds: z.array(id).max(3),
  testimonials: z.array(z.object({ id, quote: text(2000), name: text(200), location: text(200), rating: z.number().int().min(1).max(5) })).max(50),
  transformations: z.array(z.object({ id, caption: text(300), beforeSrc: url, afterSrc: url })).max(2),
});

const list = (item) => z.object({ items: z.array(item).max(200) });

export const DOCS = {
  projects: list(project),
  services: list(service),
  team: list(member),
  certificates: list(certificate),
  home,
};

/** Validates `data` for `doc`; throws a 400-style error when it does not fit. */
export function parseDoc(doc, data) {
  const schema = DOCS[doc];
  if (!schema) throw Object.assign(new Error('Unknown section.'), { status: 400 });
  // strict parsing drops unknown keys rather than storing whatever was sent.
  return schema.parse(data);
}
