// /api/auth/<action> — admin sign-in, invite-only sign-up, email confirmation, password reset.
// Messages never reveal whether an email has an account.
import { z } from 'zod';
import { tx } from '../_lib/db.mjs';
import { clientIp, fail, handle, json, readJson, sameOrigin } from '../_lib/http.mjs';
import { hashPassword, hashToken, newToken, verifyPassword } from '../_lib/password.mjs';
import { currentUser, endSession, invited, startSession, throttle } from '../_lib/auth.mjs';
import { appUrl, assertMailReady, sendLinkEmail } from '../_lib/mail.mjs';

const email = z.string().trim().toLowerCase().email().max(320);
const password = z.string().min(10, 'Use at least 10 characters.').max(200);
const token = z.string().min(20).max(100);
// Verifying against this keeps "no such user" as slow as "wrong password".
const DUMMY_HASH = 'scrypt$17$8$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

const action = (request) => new URL(request.url).pathname.split('/').filter(Boolean).pop();

export const GET = handle(async (request) => {
  if (action(request) !== 'me') return fail(404, 'Not found.');
  const user = await currentUser(request);
  return json({ user });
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
    return tx(async (sql) => {
      const [u] = await sql('select id, email, password_hash, email_confirmed_at from auth.users where email = $1', [e]);
      const ok = await verifyPassword(p, u?.password_hash ?? DUMMY_HASH);
      if (!u || !ok || !invited(u.email)) return fail(401, 'Incorrect email or password.');
      if (!u.email_confirmed_at) return fail(403, 'Please confirm your email first: use the link we sent you.');
      const setCookie = await startSession(sql, u.id);
      return json({ user: { id: u.id, email: u.email } }, 200, { 'set-cookie': setCookie });
    });
  },

  async logout(request) {
    return json({ ok: true }, 200, { 'set-cookie': await endSession(request) });
  },

  async signup(request, body) {
    const { email: e, password: p } = z.object({ email, password }).parse(body);
    if (await throttle(`signup-ip:${clientIp(request)}`, 5, 3600)) return fail(429, 'Too many attempts. Please try again later.');
    const done = json({ ok: true, message: 'If this email is on the staff list, a confirmation link is on its way.' });
    if (!invited(e)) return done;
    assertMailReady();
    const hash = await hashPassword(p);
    const link = await tx(async (sql) => {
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
    return tx(async (sql) => {
      const userId = await useEmailToken(sql, raw, 'confirm_email');
      if (!userId) return fail(400, 'This link has expired or was already used. Sign up again to get a new one.');
      const [u] = await sql('update auth.users set email_confirmed_at = now(), updated_at = now() where id = $1 returning id, email', [userId]);
      if (!invited(u.email)) return fail(403, 'This email is no longer on the staff list.');
      return json({ user: u }, 200, { 'set-cookie': await startSession(sql, u.id) });
    });
  },

  async forgot(request, body) {
    const { email: e } = z.object({ email }).parse(body);
    if (await throttle(`forgot:${e}`, 3, 3600) || await throttle(`forgot-ip:${clientIp(request)}`, 10, 3600))
      return fail(429, 'Too many requests. Please try again later.');
    assertMailReady();
    const link = await tx(async (sql) => {
      const [u] = await sql('select id, email from auth.users where email = $1 and email_confirmed_at is not null', [e]);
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
    return tx(async (sql) => {
      const userId = await useEmailToken(sql, raw, 'reset_password');
      if (!userId) return fail(400, 'This link has expired or was already used. Ask for a new one.');
      const [u] = await sql('update auth.users set password_hash = $1, updated_at = now() where id = $2 returning id, email', [hash, userId]);
      // A new password signs out every other device.
      await sql('delete from auth.sessions where user_id = $1', [userId]);
      if (!invited(u.email)) return fail(403, 'This email is no longer on the staff list.');
      return json({ user: u }, 200, { 'set-cookie': await startSession(sql, u.id) });
    });
  },
};

export const POST = handle(async (request) => {
  if (!sameOrigin(request)) return fail(403, 'Not allowed.');
  const run = ACTIONS[action(request)];
  if (!run) return fail(404, 'Not found.');
  const body = request.headers.get('content-length') === '0' ? {} : await readJson(request, 5_000).catch(() => ({}));
  return run(request, body);
});
