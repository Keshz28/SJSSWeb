// /api/admin/security — the Security page.
//   GET: your two-step status, your signed-in devices and recent sign-in log; for the
//        owner, also every staff account and the whole log.
//   POST {action, ...}: set up two-step sign-in, new recovery codes, sign devices out;
//        owner only: change roles, switch accounts off/on, reset someone's two-step sign-in.
import { z } from 'zod';
import QRCode from 'qrcode';
import { tx } from '../_lib/db.mjs';
import { describeDevice, fail, handle, json, readJson, sameOrigin } from '../_lib/http.mjs';
import { invitedEntries, logEvent, requireUser, sendSecurityNotice, throttle } from '../_lib/auth.mjs';
import {
  decryptSecret, encryptSecret, hashRecoveryCode, newRecoveryCodes, newTotpSecret, otpauthUri, verifyTotp,
} from '../_lib/totp.mjs';

const device = (ua) => describeDevice(ua ?? '');

export const GET = handle(async (request) => {
  const { user, response } = await requireUser(request, { setup: true });
  if (response) return response;
  const owner = user.role === 'owner';
  const out = await tx(async (sql) => {
    const [{ left }] = await sql(
      'select count(*)::int as left from auth.recovery_codes where user_id = $1 and used_at is null', [user.id]);
    const sessions = await sql(
      `select id, created_at, last_seen_at, ip, user_agent from auth.sessions
        where user_id = $1 and expires_at > now() and last_seen_at > now() - interval '7 days'
        order by last_seen_at desc`, [user.id]);
    const events = await sql(
      `select e.id, e.event, e.email, e.ip, e.user_agent, e.detail, e.created_at from auth.events e
        ${owner ? '' : 'where e.user_id = $1'} order by e.created_at desc limit ${owner ? 300 : 50}`,
      owner ? [] : [user.id]);
    const result = {
      me: { email: user.email, role: user.role, twoFactor: user.twoFactor, recoveryCodesLeft: left },
      sessions: sessions.map((s) => ({ ...s, device: device(s.user_agent), current: s.id === user.sessionId, user_agent: undefined })),
      events: events.map((e) => ({ ...e, device: device(e.user_agent), user_agent: undefined })),
    };
    if (owner) {
      result.staff = await sql(
        `select u.id, u.email, u.role, u.created_at, u.email_confirmed_at is not null as confirmed,
                u.disabled_at, u.totp_enabled_at is not null as two_factor,
                (select max(created_at) from auth.events where user_id = u.id and event = 'sign_in') as last_sign_in,
                (select count(*)::int from auth.sessions s where s.user_id = u.id and s.expires_at > now()
                   and s.last_seen_at > now() - interval '7 days') as active_sessions
           from auth.users u order by u.role, u.email`);
      const emails = new Set(result.staff.map((s) => s.email));
      result.invited = invitedEntries().filter((e) => !emails.has(e));
    }
    return result;
  });
  return json(out);
});

const Body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('2fa-start') }),
  z.object({ action: z.literal('2fa-enable'), code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code.') }),
  z.object({ action: z.literal('recovery-codes'), code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code.') }),
  z.object({ action: z.literal('sign-out-session'), sessionId: z.string().uuid() }),
  z.object({ action: z.literal('sign-out-others') }),
  z.object({ action: z.literal('sign-out-user'), userId: z.string().uuid() }),
  z.object({ action: z.literal('set-role'), userId: z.string().uuid(), role: z.enum(['owner', 'staff']) }),
  z.object({ action: z.literal('switch-off'), userId: z.string().uuid() }),
  z.object({ action: z.literal('switch-on'), userId: z.string().uuid() }),
  z.object({ action: z.literal('reset-2fa'), userId: z.string().uuid() }),
]);

const OWNER_ONLY = new Set(['sign-out-user', 'set-role', 'switch-off', 'switch-on', 'reset-2fa']);
const SETUP_OK = new Set(['2fa-start', '2fa-enable']);

export const POST = handle(async (request) => {
  if (!sameOrigin(request)) return fail(403, 'Not allowed.');
  const body = Body.parse(await readJson(request, 2_000));
  const { user, response } = await requireUser(request, { setup: SETUP_OK.has(body.action), owner: OWNER_ONLY.has(body.action) });
  if (response) return response;
  if (body.userId === user.id) return fail(400, 'You cannot do that to your own account.');
  const log = (sql, event, detail) => logEvent(sql, request, { userId: user.id, email: user.email, event, detail });

  switch (body.action) {
    case '2fa-start': {
      if (user.twoFactor) return fail(409, 'Two-step sign-in is already on.');
      const key = newTotpSecret();
      // Kept but not active until a correct code proves the app was set up.
      await tx((sql) => sql('update auth.users set totp_secret = $1, totp_last_step = null where id = $2', [encryptSecret(key), user.id]));
      const uri = otpauthUri(key, user.email);
      const qr = await QRCode.toDataURL(uri, { errorCorrectionLevel: 'M', margin: 1, width: 240 });
      return json({ qr, secret: uri.match(/secret=([A-Z2-7]+)/)[1] });
    }

    case '2fa-enable': {
      if (user.twoFactor) return fail(409, 'Two-step sign-in is already on.');
      if (await throttle(`2fa-setup:${user.id}`, 10, 900)) return fail(429, 'Too many tries. Please wait 15 minutes.');
      const codes = newRecoveryCodes();
      const ok = await tx(async (sql) => {
        const [u] = await sql('select totp_secret from auth.users where id = $1', [user.id]);
        if (!u?.totp_secret) return false;
        const step = verifyTotp(decryptSecret(u.totp_secret), body.code);
        if (step == null) return false;
        await sql('update auth.users set totp_enabled_at = now(), totp_last_step = $1 where id = $2', [step, user.id]);
        await replaceRecoveryCodes(sql, user.id, codes);
        await log(sql, '2fa_enabled');
        return true;
      });
      if (!ok) return fail(400, 'That code is not right. Make sure your phone’s time is set automatically, then try the newest code.');
      await sendSecurityNotice(user.email, 'Two-step sign-in is now on for your SJ Sunrise admin account',
        'Two-step sign-in with an authenticator app was switched on for your SJ Sunrise website admin account.');
      return json({ ok: true, recoveryCodes: codes });
    }

    case 'recovery-codes': {
      if (await throttle(`2fa-setup:${user.id}`, 10, 900)) return fail(429, 'Too many tries. Please wait 15 minutes.');
      const codes = newRecoveryCodes();
      const ok = await tx(async (sql) => {
        const [u] = await sql('select totp_secret, totp_last_step from auth.users where id = $1 and totp_enabled_at is not null', [user.id]);
        const step = u && verifyTotp(decryptSecret(u.totp_secret), body.code, u.totp_last_step);
        if (step == null) return false;
        await sql('update auth.users set totp_last_step = $1 where id = $2', [step, user.id]);
        await replaceRecoveryCodes(sql, user.id, codes);
        await log(sql, 'recovery_codes_replaced');
        return true;
      });
      return ok ? json({ ok: true, recoveryCodes: codes }) : fail(400, 'That code is not right. Try the newest code in your app.');
    }

    case 'sign-out-session': {
      // Your own devices; the owner can sign out anyone's.
      const rows = await tx(async (sql) => {
        const r = await sql(
          `delete from auth.sessions s using auth.users u where s.id = $1 and u.id = s.user_id
             and (s.user_id = $2 or $3) returning u.email`, [body.sessionId, user.id, user.role === 'owner']);
        if (r.length) await log(sql, 'session_signed_out', { of: r[0].email });
        return r;
      });
      return rows.length ? json({ ok: true }) : fail(404, 'That device is already signed out.');
    }

    case 'sign-out-others': {
      const n = await tx(async (sql) => {
        const r = await sql('delete from auth.sessions where user_id = $1 and id <> $2 returning id', [user.id, user.sessionId]);
        await log(sql, 'other_sessions_signed_out', { count: r.length });
        return r.length;
      });
      return json({ ok: true, count: n });
    }

    case 'sign-out-user': {
      const target = await ownerChange(body.userId, async (sql, t) => {
        await sql('delete from auth.sessions where user_id = $1', [t.id]);
        await log(sql, 'user_signed_out', { of: t.email });
      });
      return target ?? fail(404, 'No such account.');
    }

    case 'set-role': {
      const target = await ownerChange(body.userId, async (sql, t) => {
        await sql('update auth.users set role = $1, updated_at = now() where id = $2', [body.role, t.id]);
        await log(sql, 'role_changed', { of: t.email, role: body.role });
      });
      return target ?? fail(404, 'No such account.');
    }

    case 'switch-off':
    case 'switch-on': {
      const off = body.action === 'switch-off';
      const target = await ownerChange(body.userId, async (sql, t) => {
        await sql(`update auth.users set disabled_at = ${off ? 'now()' : 'null'}, updated_at = now() where id = $1`, [t.id]);
        if (off) await sql('delete from auth.sessions where user_id = $1', [t.id]);
        await log(sql, off ? 'account_switched_off' : 'account_switched_on', { of: t.email });
      });
      return target ?? fail(404, 'No such account.');
    }

    case 'reset-2fa': {
      // For a lost phone: they sign in with their password and set up the app again.
      let email = null;
      const target = await ownerChange(body.userId, async (sql, t) => {
        email = t.email;
        await sql(`update auth.users set totp_secret = null, totp_enabled_at = null, totp_last_step = null, updated_at = now()
                    where id = $1`, [t.id]);
        await sql('delete from auth.recovery_codes where user_id = $1', [t.id]);
        await sql('delete from auth.sessions where user_id = $1', [t.id]);
        await log(sql, '2fa_reset_by_owner', { of: t.email });
      });
      if (email) await sendSecurityNotice(email, 'Two-step sign-in was reset on your SJ Sunrise admin account',
        'The site owner reset two-step sign-in on your SJ Sunrise website admin account. Sign in with your password and set up your authenticator app again.');
      return target ?? fail(404, 'No such account.');
    }
  }
});

async function replaceRecoveryCodes(sql, userId, codes) {
  await sql('delete from auth.recovery_codes where user_id = $1', [userId]);
  for (const c of codes) await sql('insert into auth.recovery_codes(code_hash, user_id) values ($1, $2)', [hashRecoveryCode(c), userId]);
}

/** Runs an owner's change on another account. Never leaves the site without an owner. */
async function ownerChange(userId, change) {
  return tx(async (sql) => {
    const [t] = await sql('select id, email, role from auth.users where id = $1 for update', [userId]);
    if (!t) return null;
    await change(sql, t);
    const [{ owners }] = await sql(
      `select count(*)::int as owners from auth.users where role = 'owner' and disabled_at is null and email_confirmed_at is not null`);
    if (owners < 1) throw Object.assign(new Error('The site must keep at least one active owner.'), { status: 409 });
    return json({ ok: true });
  });
}
