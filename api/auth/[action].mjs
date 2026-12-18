// /api/auth/<action> — admin sign-in, invite-only sign-up, email confirmation, password reset.
// Messages never reveal whether an email has an account.
import { z } from 'zod';
import { tx } from '../_lib/db.mjs';
import { clientIp, cookie, fail, handle, json, readJson, sameOrigin } from '../_lib/http.mjs';
import { hashPassword, hashToken, newToken, verifyPassword } from '../_lib/password.mjs';
import {
  PENDING_COOKIE, clearPendingCookie, completeLogin, currentUser, endSession, invited, logEvent, publicUser,
  issueLockLink, sendSignInAlert, sendSecurityNotice, staffAllowed, startPending, throttle,
} from '../_lib/auth.mjs';
import { decryptSecret, hashRecoveryCode, verifyTotp } from '../_lib/totp.mjs';
import { appUrl, assertMailReady, sendLinkEmail } from '../_lib/mail.mjs';

const email = z.string().trim().toLowerCase().email().max(320);
const password = z.string().min(10, 'Use at least 10 characters.').max(200);
const token = z.string().min(20).max(100);
// Verifying against this keeps "no such user" as slow as "wrong password".
const DUMMY_HASH = 'scrypt$17$8$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

const action = (request) => new URL(request.url).pathname.split('/').filter(Boolean).pop();

export const GET = handle(async (request) => {
  if (action(request) !== 'me') return fail(404, 'Not found.');
  return json({ user: publicUser(await currentUser(request)) });
});

async function issueEmailToken(sql, userId, purpose, hours) {
  const raw = newToken();
  await sql('delete from auth.email_tokens where user_id = $1 and purpose = $2', [userId, purpose]);
  await sql(
    `insert into auth.email_tokens(token_hash, user_id, purpose, expires_at)
     values ($1, $2, $3, now() + make_interval(hours => $4))`,
    [hashToken(raw), userId, purpose, hours],
  );
  return raw;
}

/** Consumes a single-use email token; returns the user id or null. */
async function useEmailToken(sql, raw, purpose) {
  const [row] = await sql(
    `delete from auth.email_tokens where token_hash = $1 and purpose = $2 and expires_at > now() returning user_id`,
    [hashToken(raw), purpose],
  );
  return row?.user_id ?? null;
}

const ACTIONS = {
  async login(request, body) {
    const { email: e, password: p } = z.object({ email, password: z.string().max(200) }).parse(body);
    const ip = clientIp(request);
    if ((await throttle(`login-ip:${ip}`, 30, 900)) || (await throttle(`login:${e}`, 10, 900)))
      return fail(429, 'Too many attempts. Please wait 15 minutes and try again.');
    const { response, alert } = await tx(async (sql) => {
      const [u] = await sql(
        `select id, email, role, password_hash, email_confirmed_at, disabled_at, totp_enabled_at
           from auth.users where email = $1`, [e]);
      const ok = await verifyPassword(p, u?.password_hash ?? DUMMY_HASH);
      if (!u || !ok || !invited(u.email)) {
        await logEvent(sql, request, { userId: u?.id ?? null, email: e, event: 'sign_in_failed', detail: { reason: 'password' } });
        // Tell the account holder, at most once an hour so an attack cannot flood their inbox.
        const alert = u?.email_confirmed_at && invited(u.email) && !(await throttle(`alert-password:${u.id}`, 1, 3600, sql))
          ? { kind: 'wrong_password', to: u.email, ip, ua: request.headers.get('user-agent') ?? '', lockLink: await issueLockLink(sql, u.id) }
          : null;
        return { response: fail(401, 'Incorrect email or password.'), alert };
      }
      if (!u.email_confirmed_at) return { response: fail(403, 'Please confirm your email first: use the link we sent you.') };
      if (u.role !== 'owner' && !staffAllowed()) {
        await logEvent(sql, request, { userId: u.id, email: u.email, event: 'sign_in_failed', detail: { reason: 'not_owner' } });
        return { response: fail(403, 'Only the site owner can sign in to the admin.') };
      }
      if (u.disabled_at) {
        await logEvent(sql, request, { userId: u.id, email: u.email, event: 'sign_in_failed', detail: { reason: 'switched_off' } });
        return { response: fail(403, 'This account has been switched off. Ask the site owner.') };
      }
      if (u.totp_enabled_at)
        return { response: json({ twoFactor: true }, 200, { 'set-cookie': await startPending(sql, u.id) }) };
      const done = await completeLogin(sql, request, u, 'password');
      return {
        response: json({ user: publicUser({ ...u, twoFactor: false }) }, 200, done.cookies.map((c) => ['set-cookie', c])),
        alert: done.alert,
      };
    });
    await sendSignInAlert(alert);
    return response;
  },

  /** Second step: the 6-digit authenticator code, or one recovery code. */
  async verify(request, body) {
    const { code } = z.object({ code: z.string().trim().min(6).max(20) }).parse(body);
    const raw = cookie(request, PENDING_COOKIE);
    const expired = () => fail(401, 'That took too long. Please sign in again.');
    if (!raw || raw.length > 100) return expired();
    const { response, alert } = await tx(async (sql) => {
      const [p] = await sql(
        `select p.user_id, p.attempts, u.id, u.email, u.role, u.totp_secret, u.totp_last_step, u.disabled_at,
                (u.role = 'owner' or $2) as allowed
           from auth.pending_logins p join auth.users u on u.id = p.user_id
          where p.token_hash = $1 and p.expires_at > now() and u.totp_enabled_at is not null`,
        [hashToken(raw), staffAllowed()],
      );
      if (!p || p.disabled_at || !p.allowed || !invited(p.email)) return { response: expired() };
      if (await throttle(`2fa:${p.id}`, 10, 900, sql))
        return { response: fail(429, 'Too many wrong codes. Please wait 15 minutes and try again.') };

      let method = null;
      if (/^\d{6}$/.test(code)) {
        const step = verifyTotp(decryptSecret(p.totp_secret), code, p.totp_last_step);
        // Recording the step atomically stops the same code being used twice, even at once.
        if (step != null && (await sql(
          `update auth.users set totp_last_step = $1 where id = $2 and (totp_last_step is null or totp_last_step < $1) returning id`,
          [step, p.id])).length) method = 'authenticator';
      } else {
        const used = await sql(
          `update auth.recovery_codes set used_at = now() where user_id = $1 and code_hash = $2 and used_at is null returning code_hash`,
          [p.id, hashRecoveryCode(code)]);
        if (used.length) method = 'recovery_code';
      }

      if (!method) {
        const [{ attempts }] = await sql(
          'update auth.pending_logins set attempts = attempts + 1 where token_hash = $1 returning attempts', [hashToken(raw)]);
        await logEvent(sql, request, { userId: p.id, email: p.email, event: 'sign_in_failed', detail: { reason: 'code' } });
        // The password was right: that is serious, so alert (at most every 15 minutes).
        const alert = !(await throttle(`alert-code:${p.id}`, 1, 900, sql))
          ? { kind: 'wrong_code', to: p.email, ip: clientIp(request), ua: request.headers.get('user-agent') ?? '', lockLink: await issueLockLink(sql, p.id) }
          : null;
        if (attempts >= 5) {
          await sql('delete from auth.pending_logins where token_hash = $1', [hashToken(raw)]);
          return { alert, response: json({ error: 'Too many wrong codes. Please sign in again.' }, 401, { 'set-cookie': clearPendingCookie() }) };
        }
        return { alert, response: fail(400, 'That code is not right. Check your authenticator app and try again.') };
      }

      await sql('delete from auth.pending_logins where token_hash = $1', [hashToken(raw)]);
      const done = await completeLogin(sql, request, p, method);
      const [{ left }] = await sql(
        'select count(*)::int as left from auth.recovery_codes where user_id = $1 and used_at is null', [p.id]);
      return {
        response: json(
          { user: publicUser({ ...p, twoFactor: true }), recoveryCodesLeft: left },
          200,
          [...done.cookies, clearPendingCookie()].map((c) => ['set-cookie', c]),
        ),
        alert: done.alert,
      };
    });
    await sendSignInAlert(alert);
    return response;
  },

  async logout(request) {
    const user = await currentUser(request);
    if (user) await tx((sql) => logEvent(sql, request, { userId: user.id, email: user.email, event: 'sign_out' }));
    return json({ ok: true }, 200, [['set-cookie', await endSession(request)], ['set-cookie', clearPendingCookie()]]);
  },

  async signup(request, body) {
    const { email: e, password: p } = z.object({ email, password }).parse(body);
    if (await throttle(`signup-ip:${clientIp(request)}`, 5, 3600)) return fail(429, 'Too many attempts. Please try again later.');
    const done = json({ ok: true, message: 'If this email is on the staff list, a confirmation link is on its way.' });
    if (!invited(e)) return done;
    assertMailReady();
    // Single-admin mode: once the owner's account exists, nobody else can sign up.
    const hash = await hashPassword(p);
    const link = await tx(async (sql) => {
      if (!staffAllowed()) {
        const [{ taken }] = await sql(
          `select exists(select 1 from auth.users where role = 'owner' and email_confirmed_at is not null and email <> $1) as taken`, [e]);
        if (taken) return null;
      }
      const [u] = await sql(
        `insert into auth.users(email, password_hash) values ($1, $2)
         on conflict (email) do update set password_hash = excluded.password_hash, updated_at = now()
           where auth.users.email_confirmed_at is null
         returning id`,
        [e, hash],
      );
      if (!u) return null; // already confirmed: leave the account alone
      return `${appUrl()}/admin/confirm?token=${await issueEmailToken(sql, u.id, 'confirm_email', 24)}`;
    });
    if (link) await sendLinkEmail({
      to: e, subject: 'Confirm your SJ Sunrise admin account',
      intro: 'Confirm your email to finish setting up your admin account for the SJ Sunrise website. The link works for 24 hours.',
      action: 'Confirm my email', link,
    });
    return done;
  },

  async confirm(request, body) {
    const { token: raw } = z.object({ token }).parse(body);
    const { response, alert } = await tx(async (sql) => {
      const userId = await useEmailToken(sql, raw, 'confirm_email');
      if (!userId) return { response: fail(400, 'This link has expired or was already used. Sign up again to get a new one.') };
      const [u] = await sql(
        `update auth.users set email_confirmed_at = now(), updated_at = now() where id = $1
         returning id, email, role, disabled_at`, [userId]);
      if (!invited(u.email) || u.disabled_at) return { response: fail(403, 'This email is no longer on the staff list.') };
      // The very first account on the site becomes its owner.
      const [owner] = await sql(
        `update auth.users set role = 'owner' where id = $1
           and not exists (select 1 from auth.users where role = 'owner') returning role`, [u.id]);
      if (owner) u.role = 'owner';
      if (u.role !== 'owner' && !staffAllowed()) return { response: fail(403, 'New admin accounts are closed. Only the site owner can use the admin.') };
      await logEvent(sql, request, { userId: u.id, email: u.email, event: 'account_confirmed', detail: { role: u.role } });
      const done = await completeLogin(sql, request, u, 'email_link');
      return {
        response: json({ user: publicUser({ ...u, twoFactor: false }) }, 200, done.cookies.map((c) => ['set-cookie', c])),
        alert: done.alert,
      };
    });
    await sendSignInAlert(alert);
    return response;
  },

  async forgot(request, body) {
    const { email: e } = z.object({ email }).parse(body);
    if (await throttle(`forgot:${e}`, 3, 3600) || await throttle(`forgot-ip:${clientIp(request)}`, 10, 3600))
      return fail(429, 'Too many requests. Please try again later.');
    assertMailReady();
    const link = await tx(async (sql) => {
      const [u] = await sql('select id, email from auth.users where email = $1 and email_confirmed_at is not null and disabled_at is null', [e]);
      if (!u || !invited(u.email)) return null;
      return `${appUrl()}/admin/reset?token=${await issueEmailToken(sql, u.id, 'reset_password', 1)}`;
    });
    if (link) await sendLinkEmail({
      to: e, subject: 'Reset your SJ Sunrise admin password',
      intro: 'Someone asked to reset the password for your SJ Sunrise website admin account. The link works for 1 hour.',
      action: 'Choose a new password', link,
    });
    return json({ ok: true, message: 'If this email has an account, a reset link is on its way.' });
  },

  async reset(request, body) {
    const { token: raw, password: p } = z.object({ token, password }).parse(body);
    const hash = await hashPassword(p);
    const { response, notify, alert } = await tx(async (sql) => {
      const userId = await useEmailToken(sql, raw, 'reset_password');
      if (!userId) return { response: fail(400, 'This link has expired or was already used. Ask for a new one.') };
      const [u] = await sql(
        `update auth.users set password_hash = $1, updated_at = now() where id = $2
         returning id, email, role, disabled_at, totp_enabled_at is not null as two_factor`, [hash, userId]);
      // A new password signs out every device.
      await sql('delete from auth.sessions where user_id = $1', [userId]);
      await logEvent(sql, request, { userId: u.id, email: u.email, event: 'password_reset' });
      if (!invited(u.email) || u.disabled_at) return { response: fail(403, 'This email is no longer on the staff list.') };
      if (u.role !== 'owner' && !staffAllowed()) return { notify: u.email, response: json({ ok: true, message: 'Password changed.' }) };
      // An emailed link alone must never get past two-step sign-in.
      if (u.two_factor)
        return { notify: u.email, response: json({ ok: true, message: 'Password changed. Sign in with your new password and your authenticator code.' }) };
      const done = await completeLogin(sql, request, u, 'password_reset');
      return {
        notify: u.email, alert: done.alert,
        response: json({ user: publicUser({ ...u, twoFactor: false }) }, 200, done.cookies.map((c) => ['set-cookie', c])),
      };
    });
    if (notify) await sendSecurityNotice(notify, 'Your SJ Sunrise admin password was changed',
      'The password for your SJ Sunrise website admin account was just changed, and every device was signed out.');
    await sendSignInAlert(alert);
    return response;
  },
  /** "This wasn't me" from an alert email: sign every device out and switch the password off. */
  async lock(request, body) {
    const { token: raw } = z.object({ token }).parse(body);
    const email = await tx(async (sql) => {
      const userId = await useEmailToken(sql, raw, 'lock_account');
      if (!userId) return null;
      // Not a valid scrypt hash, so no password matches until it is reset by email.
      const [u] = await sql(`update auth.users set password_hash = 'locked', updated_at = now() where id = $1 returning email`, [userId]);
      await sql('delete from auth.sessions where user_id = $1', [userId]);
      await sql('delete from auth.pending_logins where user_id = $1', [userId]);
      // Any reset links already sent might be in the wrong hands too.
      await sql(`delete from auth.email_tokens where user_id = $1 and purpose = 'reset_password'`, [userId]);
      await logEvent(sql, request, { userId, email: u.email, event: 'account_locked' });
      return u.email;
    });
    if (!email) return fail(400, 'This link has expired or was already used.');
    await sendSecurityNotice(email, 'Your SJ Sunrise admin account is locked',
      'Your SJ Sunrise website admin account was locked from the link in a security email: every device is signed out and the password no longer works. To get back in, choose "Forgot password?" on the admin sign-in page, set a new password, then sign in with your authenticator code.');
    return json({ ok: true, message: 'Locked. Every device is signed out and the password is switched off. To get back in, use "Forgot password?" to set a new one, then sign in with your authenticator code.' });
  },
};

export const POST = handle(async (request) => {
  if (!sameOrigin(request)) return fail(403, 'Not allowed.');
  const run = ACTIONS[action(request)];
  if (!run) return fail(404, 'Not found.');
  const body = request.headers.get('content-length') === '0' ? {} : await readJson(request, 5_000).catch(() => ({}));
  return run(request, body);
});
