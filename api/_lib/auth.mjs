// Admin sessions and throttling (sjss-accounts' auth.ts, for Web-standard functions).
import { tx } from './db.mjs';
import { hashToken, newToken } from './password.mjs';
import { cookie, fail } from './http.mjs';

/** Sessions end 30 days after sign-in, or after 7 days without any activity. */
const SESSION_DAYS = 30, IDLE_DAYS = 7;
const PROD = process.env.NODE_ENV === 'production';
// __Host- makes browsers refuse the cookie unless it is Secure, host-only and path=/.
export const SESSION_COOKIE = PROD ? '__Host-sjss-web-session' : 'sjss-web-session';

/** Lower-cased invite list from ALLOWED_SIGNUP_EMAILS: emails and/or @domains. */
function inviteList() {
  return (process.env.ALLOWED_SIGNUP_EMAILS ?? '')
    .split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
}

/** True when this email may have an admin account. An empty list allows nobody. */
export function invited(email) {
  const e = String(email).toLowerCase();
  return inviteList().some((entry) => (entry.startsWith('@') ? e.endsWith(entry) : e === entry));
}

/**
 * The signed-in, confirmed admin for this request, or null. Removing someone from
 * ALLOWED_SIGNUP_EMAILS also ends their access on their next request.
 */
export async function currentUser(request) {
  const token = cookie(request, SESSION_COOKIE);
  if (!token || token.length > 100) return null;
  const user = await tx(async (sql) => {
    const [row] = await sql(
      `select u.id, u.email, s.last_seen_at < now() - interval '1 hour' as stale
         from auth.sessions s join auth.users u on u.id = s.user_id
        where s.token_hash = $1 and s.expires_at > now()
          and s.last_seen_at > now() - make_interval(days => $2)
          and u.email_confirmed_at is not null`,
      [hashToken(token), IDLE_DAYS],
    );
    if (!row) return null;
    // Record activity at most hourly: the idle timeout without a write per request.
    if (row.stale) await sql('update auth.sessions set last_seen_at = now() where token_hash = $1', [hashToken(token)]);
    return { id: row.id, email: row.email };
  });
  return user && invited(user.email) ? user : null;
}

/** For admin endpoints: the user, or a 401 response to return instead. */
export async function requireUser(request) {
  const user = await currentUser(request);
  return user ? { user } : { response: fail(401, 'Please sign in again.') };
}

function sessionCookie(value, maxAge) {
  return [
    `${SESSION_COOKIE}=${value}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${maxAge}`, PROD ? 'Secure' : '',
  ].filter(Boolean).join('; ');
}

/** Creates a session row; returns the Set-Cookie header value. */
export async function startSession(sql, userId) {
  const token = newToken();
  await sql('delete from auth.sessions where user_id = $1 and expires_at <= now()', [userId]);
  await sql(
    `insert into auth.sessions(token_hash, user_id, expires_at) values ($1, $2, now() + make_interval(days => $3))`,
    [hashToken(token), userId, SESSION_DAYS],
  );
  return sessionCookie(token, SESSION_DAYS * 24 * 60 * 60);
}

/** Deletes the session; returns the Set-Cookie header value that clears it. */
export async function endSession(request) {
  const token = cookie(request, SESSION_COOKIE);
  if (token) await tx((sql) => sql('delete from auth.sessions where token_hash = $1', [hashToken(token)]));
  return sessionCookie('', 0);
}

/** Fixed-window throttle: counts a hit and returns true when the caller is over the limit. */
export async function throttle(key, limit, windowSeconds) {
  return tx(async (sql) => {
    const [row] = await sql(
      `insert into auth.rate_limits as r(key, window_start, hits) values ($1, now(), 1)
       on conflict (key) do update set
         hits = case when r.window_start <= now() - make_interval(secs => $2) then 1 else r.hits + 1 end,
         window_start = case when r.window_start <= now() - make_interval(secs => $2) then now() else r.window_start end
       returning hits`,
      [key, windowSeconds],
    );
    return row.hits > limit;
  });
}
