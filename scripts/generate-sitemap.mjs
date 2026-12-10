/**
 * Generates public/sitemap.xml and public/robots.txt from the route list.
 *
 * Run before building for production:
 *   node scripts/generate-sitemap.mjs
 *
 * Reads SITE_URL from src/app/shared/site.config.ts so there is one place to
 * change the domain.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function read(relative) {
  return readFileSync(resolve(root, relative), 'utf8');
}

/** Pulls a string constant out of a TS source file without compiling it. */
function constant(source, name) {
  const match = source.match(new RegExp(`${name}\\s*=\\s*['"\`]([^'"\`]+)['"\`]`));
  return match?.[1] ?? '';
}

/** Extracts `title` and `id` pairs from a DEFAULT_* array literal. */
function entries(source, arrayName) {
  const start = source.indexOf(`${arrayName}: `);
  if (start === -1) return [];

  const slice = source.slice(start, source.indexOf('\n];', start));
  const found = [];
  const re = /id:\s*(\d+),\s*title:\s*'([^']+)'/g;
  let m;
  while ((m = re.exec(slice))) {
    found.push({ id: Number(m[1]), title: m[2] });
  }
  return found;
}

function slugify(title) {
  return title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

const toSlug = (item) => `${slugify(item.title)}-${item.id}`;

const config = read('src/app/shared/site.config.ts');
const siteUrl = constant(config, 'SITE_URL').replace(/\/$/, '');

const data = read('src/app/admin/services/data.service.ts');
const services = entries(data, 'DEFAULT_SERVICES');
const projects = entries(data, 'DEFAULT_PROJECTS');

const today = new Date().toISOString().slice(0, 10);

const urls = [
  { loc: '/', priority: '1.0', freq: 'weekly' },
  { loc: '/services', priority: '0.9', freq: 'monthly' },
  { loc: '/projects', priority: '0.9', freq: 'weekly' },
  { loc: '/about', priority: '0.7', freq: 'yearly' },
  { loc: '/contact', priority: '0.8', freq: 'yearly' },
  ...services.map((s) => ({ loc: `/services/${toSlug(s)}`, priority: '0.8', freq: 'monthly' })),
  ...projects.map((p) => ({ loc: `/projects/${toSlug(p)}`, priority: '0.7', freq: 'monthly' })),
];

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (u) => `  <url>
    <loc>${siteUrl}${u.loc}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${u.freq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`
  )
  .join('\n')}
</urlset>
`;

const robots = `User-agent: *
Allow: /

# The admin panel holds no public content.
Disallow: /admin

Sitemap: ${siteUrl}/sitemap.xml
`;

mkdirSync(resolve(root, 'public'), { recursive: true });
writeFileSync(resolve(root, 'public/sitemap.xml'), sitemap, 'utf8');
writeFileSync(resolve(root, 'public/robots.txt'), robots, 'utf8');

console.log(`sitemap.xml written with ${urls.length} URLs (${siteUrl})`);
console.log('robots.txt written');
