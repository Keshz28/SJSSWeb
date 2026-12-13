// Runs the Vercel functions in ./api locally on http://localhost:3001, the same way
// Vercel calls them: a Web Request in, a Web Response out. `npm start` proxies /api here.
import { createServer } from 'node:http';
import { existsSync, readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';

process.env.NODE_ENV ??= 'development';
if (existsSync('.env.local')) process.loadEnvFile('.env.local');

const ROOT = join(process.cwd(), 'api');

/** /api/auth/login → api/auth/login.mjs, or api/auth/[action].mjs. */
function resolve(pathname) {
  const parts = pathname.replace(/^\/api\/?/, '').split('/').filter(Boolean);
  if (!parts.length || parts.some((p) => p.startsWith('_') || p.includes('..'))) return null;
  let dir = ROOT;
  for (let i = 0; i < parts.length; i++) {
    const last = i === parts.length - 1;
    const names = existsSync(dir) ? readdirSync(dir) : [];
    if (last) {
      if (names.includes(`${parts[i]}.mjs`)) return join(dir, `${parts[i]}.mjs`);
      const dyn = names.find((n) => /^\[.+\]\.mjs$/.test(n));
      return dyn ? join(dir, dyn) : null;
    }
    dir = join(dir, parts[i]);
  }
  return null;
}

createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const file = resolve(url.pathname);
  const mod = file ? await import(pathToFileURL(file).href) : null;
  const fn = mod?.[req.method];
  if (!fn) { res.writeHead(file ? 405 : 404).end(); return; }
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (v != null) headers.set(k, Array.isArray(v) ? v.join(', ') : v);
  const body = ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks);
  const response = await fn(new Request(url, { method: req.method, headers, body }));
  const out = {};
  response.headers.forEach((v, k) => { if (k !== 'set-cookie') out[k] = v; });
  const cookies = response.headers.getSetCookie();
  if (cookies.length) out['set-cookie'] = cookies;
  res.writeHead(response.status, out).end(Buffer.from(await response.arrayBuffer()));
  console.log(`${req.method} ${url.pathname} → ${response.status}`);
}).listen(3001, () => console.log('API functions on http://localhost:3001'));
