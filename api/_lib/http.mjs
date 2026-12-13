// Small helpers for Web-standard (Request → Response) Vercel functions.

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
}

export const fail = (status, message) => json({ error: message }, status);

/**
 * Reads a JSON body, refusing anything that is not JSON or is larger than `maxBytes`.
 * Requiring application/json also means a plain HTML form on another site cannot
 * post here (that would be a CORS preflight, which we never answer).
 */
export async function readJson(request, maxBytes = 200_000) {
  if (!(request.headers.get('content-type') ?? '').includes('application/json'))
    throw Object.assign(new Error('Expected JSON.'), { status: 415 });
  const text = await request.text();
  if (text.length > maxBytes) throw Object.assign(new Error('Request too large.'), { status: 413 });
  try { return JSON.parse(text); } catch { throw Object.assign(new Error('Invalid JSON.'), { status: 400 }); }
}

/** State-changing requests must come from this site's own pages. */
export function sameOrigin(request) {
  const origin = request.headers.get('origin');
  if (!origin) return false;
  const allowed = new Set([new URL(request.url).origin]);
  if (process.env.APP_URL) allowed.add(new URL(process.env.APP_URL).origin);
  // The Angular dev server (4200) proxies /api to the local API server.
  if (process.env.NODE_ENV !== 'production') allowed.add('http://localhost:4200');
  return allowed.has(origin);
}

export function cookie(request, name) {
  const header = request.headers.get('cookie') ?? '';
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return undefined;
}

/** Best-effort client IP. Vercel sets x-real-ip / x-forwarded-for itself. */
export function clientIp(request) {
  return request.headers.get('x-real-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
}

/** Wraps a handler so thrown errors become clean JSON responses (no stack traces leak). */
export function handle(fn) {
  return async (request) => {
    try {
      return await fn(request);
    } catch (error) {
      if (error?.status) return fail(error.status, error.message);
      if (error?.name === 'ZodError') return fail(400, 'Some details are missing or not valid.');
      console.error(error);
      return fail(500, 'Something went wrong. Please try again.');
    }
  };
}
