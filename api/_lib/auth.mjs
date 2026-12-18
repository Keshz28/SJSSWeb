// Admin sessions, roles, two-step sign-in state, the sign-in log and throttling
// (sjss-accounts' auth.ts, for Web-standard functions).
import { tx } from './db.mjs';
import { hashToken, newToken } from './password.mjs';
import { clientIp, cookie, describeDevice, fail, userAgent } from './http.mjs';
import { appUrl, sendNotice } from './mail.mjs';

/** Sessions end 7 days after sign-in, or after 1 day without any activity. */
const SESSION_DAYS = 7, IDLE_DAYS = 1;
const PROD = process.env.NODE_ENV === 'production';
// __Host- makes browsers refuse the cookie unless it is Secure, host-only and path=/.
const name = (n) => (PROD ? `__Host-sjss-web-${n}` : `sjss-web-${n}`);
export const SESSION_COOKIE = name('session');
/** Password accepted, authenticator code still to come. Lives 5 minutes. */
export const PENDING_COOKIE = name('2fa');
/** A random id per browser, so a sign-in from a new device can be noticed. */
const DEVICE_COOKIE = name('device');

/**
 * Single-admin mode (the default): only the owner can sign up, sign in or use the
 * admin. ALLOW_STAFF_ACCOUNTS=on reopens staff accounts if that is ever wanted.
 */
export const staffAllowed = () => process.env.ALLOW_STAFF_ACCOUNTS === 'on';

/** Every admin must have two-step sign-in. REQUIRE_2FA=off is for local testing only. */
const enforce2fa = () => !(process.env.REQUIRE_2FA === 'off' && !PROD);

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

/** Invite-list entries for the owner's Staff list. */
export const invitedEntries = () => inviteList();

/**
 * The signed-in, confirmed, not switched-off admin for this request, or null.
 * Removing someone from ALLOWED_SIGNUP_EMAILS also ends their access on their next request.
 */
export async function currentUser(request) {
  const token = cookie(request, SESSION_COOKIE);
  if (!token || token.length > 100) return null;
  const user = await tx(async (sql) => {
    const [row] = await sql(
      `select u.id, u.email, u.role, u.totp_enabled_at is not null as two_factor, s.id as session_id,
              s.last_seen_at < now() - interval '1 hour' as stale
         from auth.sessions s join auth.users u on u.id = s.user_id
        where s.token_hash = $1 and s.expires_at > now()
          and s.last_seen_at > now() - make_interval(days => $2)
          and u.email_confirmed_at is not null and u.disabled_at is null
          and (u.role = 'owner' or $3)`,
      [hashToken(token), IDLE_DAYS, staffAllowed()],
    );
    if (!row) return null;
    // Record activity at most hourly: the idle timeout without a write per request.
    if (row.stale) await sql('update auth.sessions set last_seen_at = now() where token_hash = $1', [hashToken(token)]);
    return { id: row.id, email: row.email, role: row.role, twoFactor: row.two_factor, sessionId: row.session_id };
  });
  return user && invited(user.email) ? user : null;
}

/** What the browser may know about the signed-in admin. */
export const publicUser = (u) => u && ({ id: u.id, email: u.email, role: u.role, twoFactor: u.twoFactor });

/**
 * For admin endpoints: the user, or an error response to return instead.
 *   owner: only the owner may do this.
 *   setup: allowed before two-step sign-in is set up (only the Security page uses this).
 */
export async function requireUser(request, { owner = false, setup = false } = {}) {
  const user = await currentUser(request);
  if (!user) return { response: fail(401, 'Please sign in again.') };
  if (!user.twoFactor && !setup && enforce2fa())
    return { response: json403('Set up two-step sign-in first (Admin → Security).', '2fa_required') };
  if (owner && user.role !== 'owner') return { response: fail(403, 'Only the owner can do this.') };
  return { user };
}

function json403(message, code) {
  return new Response(JSON.stringify({ error: message, code }), {
    status: 403, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

function cookieHeader(cookieName, value, maxAge) {
  return [
    `${cookieName}=${value}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${maxAge}`, PROD ? 'Secure' : '',
  ].filter(Boolean).join('; ');
}

/** Creates a session row; returns the Set-Cookie header value. */
export async function startSession(sql, userId, request) {
  const token = newToken();
  await sql('delete from auth.sessions where user_id = $1 and expires_at <= now()', [userId]);
  await sql(
    `insert into auth.sessions(token_hash, user_id, expires_at, ip, user_agent)
     values ($1, $2, now() + make_interval(days => $3), $4, $5)`,
    [hashToken(token), userId, SESSION_DAYS, clientIp(request), userAgent(request)],
  );
  return cookieHeader(SESSION_COOKIE, token, SESSION_DAYS * 24 * 60 * 60);
}

/** Deletes the session; returns the Set-Cookie header value that clears it. */
export async function endSession(request) {
  const token = cookie(request, SESSION_COOKIE);
  if (token) await tx((sql) => sql('delete from auth.sessions where token_hash = $1', [hashToken(token)]));
  return cookieHeader(SESSION_COOKIE, '', 0);
}

/** Password accepted for an account with two-step sign-in: remember that for 5 minutes. */
export async function startPending(sql, userId) {
  const token = newToken();
  await sql('delete from auth.pending_logins where expires_at <= now() or user_id = $1', [userId]);
  await sql(
    `insert into auth.pending_logins(token_hash, user_id, expires_at) values ($1, $2, now() + interval '5 minutes')`,
    [hashToken(token), userId],
  );
  return cookieHeader(PENDING_COOKIE, token, 300);
}

export const clearPendingCookie = () => cookieHeader(PENDING_COOKIE, '', 0);

/**
 * Finishes a sign-in: session, device check and log entry. Returns the Set-Cookie
 * values and, when this browser is new for the account, an alert to send after
 * the transaction commits (see sendNewDeviceAlert).
 */
export async function completeLogin(sql, request, user, method) {
  const cookies = [await startSession(sql, user.id, request)];
  let deviceToken = cookie(request, DEVICE_COOKIE);
  if (!deviceToken || deviceToken.length > 100) {
    deviceToken = newToken();
  }
  // Refreshed on every sign-in so it outlives the 400-day browser cap while in use.
  cookies.push(cookieHeader(DEVICE_COOKIE, deviceToken, 400 * 24 * 60 * 60));
  const deviceHash = hashToken(deviceToken);
  const [{ known, any }] = await sql(
    `select exists(select 1 from auth.devices where user_id = $1 and device_hash = $2) as known,
            exists(select 1 from auth.devices where user_id = $1) as any`,
    [user.id, deviceHash],
  );
  await sql(
    `insert into auth.devices(user_id, device_hash, user_agent) values ($1, $2, $3)
     on conflict (user_id, device_hash) do update set last_seen_at = now(), user_agent = excluded.user_agent`,
    [user.id, deviceHash, userAgent(request)],
  );
  const newDevice = !known && any;
  await logEvent(sql, request, { userId: user.id, email: user.email, event: 'sign_in', detail: { method, newDevice } });
  return {
    cookies,
    alert: { kind: newDevice ? 'new_device' : 'sign_in', to: user.email, ip: clientIp(request), ua: userAgent(request),
      lockLink: await issueLockLink(sql, user.id) },
  };
}

/**
 * A one-click "this wasn't me" link for alert emails. Several can be valid at once
 * (one per email), each for 7 days. Opening it only shows a button; locking takes a click,
 * so email scanners that open links cannot lock the account.
 */
export async function issueLockLink(sql, userId) {
  const raw = newToken();
  await sql('delete from auth.email_tokens where expires_at <= now()');
  await sql(
    `insert into auth.email_tokens(token_hash, user_id, purpose, expires_at) values ($1, $2, 'lock_account', now() + interval '7 days')`,
    [hashToken(raw), userId],
  );
  return `${safeAppUrl()}/admin/lock?token=${raw}`;
}

const ALERTS = {
  sign_in: {
    subject: 'Sign-in to your SJ Sunrise admin account',
    text: 'Your SJ Sunrise website admin account was just signed in.',
  },
  new_device: {
    subject: 'New device signed in to your SJ Sunrise admin account',
    text: 'Your SJ Sunrise website admin account was just signed in from a device it has not used before.',
  },
  wrong_password: {
    subject: 'Failed sign-in attempt on your SJ Sunrise admin account',
    text: 'Someone just tried to sign in to your SJ Sunrise website admin account with a wrong password. (You will get at most one of these emails an hour.)',
  },
  wrong_code: {
    subject: 'URGENT: someone has your SJ Sunrise admin password',
    text: 'Someone just entered the CORRECT password for your SJ Sunrise website admin account, but a wrong authenticator code. If this was not you, your password is known to someone else: two-step sign-in stopped them, but change your password now.',
  },
};

/** Emails the account holder about a sign-in or a failed attempt. Never throws. */
export async function sendSignInAlert(alert) {
  if (!alert) return;
  const a = ALERTS[alert.kind];
  const lines = [
    a.text,
    `When: ${malaysiaTime()}\nDevice: ${describeDevice(alert.ua)}\nIP address: ${alert.ip}`,
  ];
  if (alert.kind === 'sign_in' || alert.kind === 'new_device') lines.push('If this was you, there is nothing to do.');
  if (alert.lockLink) lines.push(
    `If this was NOT you, lock the account straight away: ${alert.lockLink}`,
    `Locking signs every device out and switches off the password. To get back in, choose "Forgot password?" at ${safeAppUrl()}/admin/login, set a new password, and sign in with your authenticator code. If you think your email was accessed too, change your Google password first.`,
  );
  await sendNotice({ to: alert.to, subject: a.subject, lines })
    .catch((e) => console.error('Sign-in alert not sent:', e.message));
}

/** A short security notice to one admin (password changed, 2FA reset…). Never throws. */
export async function sendSecurityNotice(to, subject, what) {
  await sendNotice({
    to, subject,
    lines: [what, `When: ${malaysiaTime()}`, `If this was not you or the site owner, reset your password at ${safeAppUrl()}/admin/login and tell the owner straight away.`],
  }).catch((e) => console.error('Security notice not sent:', e.message));
}

const malaysiaTime = () =>
  new Date().toLocaleString('en-MY', { timeZone: 'Asia/Kuala_Lumpur', dateStyle: 'medium', timeStyle: 'short' }) + ' (Malaysia time)';
function safeAppUrl() { try { return appUrl(); } catch { return ''; } }

/** Adds a row to the sign-in log. Occasionally prunes rows older than 400 days. */
export async function logEvent(sql, request, { userId = null, email = null, event, detail = null }) {
  await sql(
    `insert into auth.events(user_id, email, event, ip, user_agent, detail) values ($1, $2, $3, $4, $5, $6)`,
    [userId, email, event, request ? clientIp(request) : null, request ? userAgent(request) : null, detail],
  );
  if (Math.random() < 0.02) await sql(`delete from auth.events where created_at < now() - interval '400 days'`);
}

/**
 * Fixed-window throttle: counts a hit and returns true when the caller is over the limit.
 * Pass `inTx` when already inside a transaction, so it uses the same connection.
 */
export async function throttle(key, limit, windowSeconds, inTx = null) {
  const run = async (sql) => {
    const [row] = await sql(
      `insert into auth.rate_limits as r(key, window_start, hits) values ($1, now(), 1)
       on conflict (key) do update set
         hits = case when r.window_start <= now() - make_interval(secs => $2) then 1 else r.hits + 1 end,
         window_start = case when r.window_start <= now() - make_interval(secs => $2) then now() else r.window_start end
       returning hits`,
      [key, windowSeconds],
    );
    return row.hits > limit;
  };
  return inTx ? run(inTx) : tx(run);
}
