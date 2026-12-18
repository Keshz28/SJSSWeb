// Keeps the Content-Security-Policy in vercel.json in step with the built pages.
//
// The policy allows scripts only from this site, the pinned three.js on jsDelivr, and
// the exact inline scripts the build produces (by SHA-256 hash). Angular, the theme
// switch and the 3D tour each put a few inline scripts in the HTML; if any of them
// changes (an Angular update, an edit to index.html), its hash changes too.
//
//   node scripts/csp.mjs           check: fails the build if a hash is missing (runs in `npm run build`)
//   node scripts/csp.mjs --write   update vercel.json with the current hashes (`npm run csp:update`)
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const OUT = 'dist/SJSSWeb/browser';
const write = process.argv.includes('--write');

/** Every directive except the generated script hashes. */
const POLICY = {
  'default-src': ["'self'"],
  'script-src': ["'self'", 'https://cdn.jsdelivr.net/npm/three@0.165.0/'],
  'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
  'font-src': ["'self'", 'https://fonts.gstatic.com', 'data:'],
  'img-src': ["'self'", 'data:', 'blob:', 'https://*.public.blob.vercel-storage.com', 'https://tile.openstreetmap.org'],
  'media-src': ["'self'", 'blob:', 'https://*.public.blob.vercel-storage.com'],
  // Admin uploads go straight from the browser to Vercel Blob.
  'connect-src': ["'self'", 'https://vercel.com', 'https://*.public.blob.vercel-storage.com'],
  // Our own 3D tour, and the Google map on the Contact page.
  'frame-src': ["'self'", 'https://maps.google.com', 'https://www.google.com'],
  'worker-src': ["'self'", 'blob:'],
  'object-src': ["'none'"],
  'base-uri': ["'self'"],
  'form-action': ["'self'"],
  'frame-ancestors': ["'self'"],
  'upgrade-insecure-requests': [],
};

const htmlFiles = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
  d.isDirectory() ? htmlFiles(join(dir, d.name)) : d.name.endsWith('.html') ? [join(dir, d.name)] : []);

const sha = (text) => `'sha256-${createHash('sha256').update(text, 'utf8').digest('base64')}'`;
const decode = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

const scripts = new Set(), handlers = new Set();
const files = htmlFiles(OUT);
for (const file of files) {
  const html = readFileSync(file, 'utf8');
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const attrs = m[1];
    if (/\bsrc\s*=/.test(attrs)) continue;
    const type = (attrs.match(/\btype\s*=\s*["']?([^"'\s>]+)/i)?.[1] ?? '').toLowerCase();
    // JSON data blocks (ng-state, ld+json) are never executed, so CSP ignores them.
    if (type && !['text/javascript', 'module', 'importmap', 'application/javascript'].includes(type)) continue;
    if (m[2].trim()) scripts.add(sha(m[2]));
  }
  // Inline event handlers, e.g. Angular's onload="this.media='all'" for deferred CSS.
  for (const m of html.matchAll(/\son[a-z]+\s*=\s*"([^"]*)"/gi)) handlers.add(sha(decode(m[1])));
  for (const m of html.matchAll(/\son[a-z]+\s*=\s*'([^']*)'/gi)) handlers.add(sha(decode(m[1])));
}

const scriptSrc = [...POLICY['script-src'], ...[...scripts].sort(),
  ...(handlers.size ? ["'unsafe-hashes'", ...[...handlers].sort()] : [])];
const policy = Object.entries({ ...POLICY, 'script-src': scriptSrc })
  .map(([k, v]) => [k, ...v].join(' ')).join('; ');

const config = JSON.parse(readFileSync('vercel.json', 'utf8'));
const header = config.headers.find((h) => h.source === '/(.*)').headers.find((h) => h.key === 'Content-Security-Policy');

if (write) {
  header.value = policy;
  writeFileSync('vercel.json', JSON.stringify(config, null, 2) + '\n');
  console.log(`CSP updated in vercel.json: ${scripts.size} inline scripts, ${handlers.size} inline handlers, from ${files.length} pages.`);
} else if (header.value !== policy) {
  const have = new Set(header.value.split(/[\s;]+/));
  const missing = [...scripts, ...handlers].filter((h) => !have.has(h));
  console.error(`\nContent-Security-Policy in vercel.json does not match the built pages.` +
    (missing.length ? `\n${missing.length} inline script hash(es) are missing, so those scripts would be blocked on the live site.` : '') +
    `\nRun "npm run csp:update" and commit vercel.json.\n`);
  process.exit(1);
} else {
  console.log(`CSP check passed: ${scripts.size} inline scripts and ${handlers.size} inline handlers are allowed by hash.`);
}
