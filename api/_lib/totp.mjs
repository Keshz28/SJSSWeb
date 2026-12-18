// Two-step sign-in with an authenticator app (RFC 6238 TOTP: 6 digits, 30 seconds,
// SHA-1, which is what Google Authenticator, Microsoft Authenticator, Authy and
// 1Password all expect), plus encryption of the stored secret and recovery codes.
import {
  createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, timingSafeEqual,
} from 'node:crypto';

const STEP_SECONDS = 30;
const DEV_SECRET = 'development-only-secret-do-not-use-in-production';

/** Key material from AUTH_SECRET. Production refuses to run without one. */
function secret() {
  const s = process.env.AUTH_SECRET;
  if (s && s.length >= 32) return s;
  if (process.env.NODE_ENV !== 'production') return DEV_SECRET;
  throw Object.assign(
    new Error('Two-step sign-in is not set up on the server yet (AUTH_SECRET is missing). Ask the site owner.'),
    { status: 503 },
  );
}

const encryptionKey = () => Buffer.from(hkdfSync('sha256', secret(), 'sjss-web', 'totp-secret-v1', 32));

/** AES-256-GCM: "v1.<iv>.<tag>.<ciphertext>", all base64url. */
export function encryptSecret(raw) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const data = Buffer.concat([cipher.update(raw), cipher.final()]);
  return ['v1', iv, cipher.getAuthTag(), data].map((p) => (typeof p === 'string' ? p : p.toString('base64url'))).join('.');
}

export function decryptSecret(stored) {
  const [v, iv, tag, data] = String(stored).split('.');
  if (v !== 'v1') throw new Error('Unknown secret format.');
  const decipher = createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(iv, 'base64url'));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(data, 'base64url')), decipher.final()]);
}

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function base32(buf) {
  let bits = 0, value = 0, out = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

/** A new 160-bit authenticator secret. */
export const newTotpSecret = () => randomBytes(20);

function hotp(key, counter) {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = createHmac('sha1', key).update(msg).digest();
  const offset = h[h.length - 1] & 15;
  return String((h.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

/** The current 30-second step. */
export const currentStep = (now = Date.now()) => Math.floor(now / 1000 / STEP_SECONDS);

/**
 * Checks a 6-digit code, allowing one step either side for clock drift. Returns the
 * matched step, or null. Steps at or before `lastStep` are refused (no replays).
 */
export function verifyTotp(key, code, lastStep = null, now = Date.now()) {
  if (!/^\d{6}$/.test(code)) return null;
  const step = currentStep(now);
  for (const s of [step - 1, step, step + 1]) {
    if (lastStep != null && s <= Number(lastStep)) continue;
    if (timingSafeEqual(Buffer.from(hotp(key, s)), Buffer.from(code))) return s;
  }
  return null;
}

/** The otpauth:// link the QR code holds. */
export function otpauthUri(key, email) {
  const label = encodeURIComponent(`SJ Sunrise Admin:${email}`);
  return `otpauth://totp/${label}?secret=${base32(key)}&issuer=${encodeURIComponent('SJ Sunrise Admin')}&algorithm=SHA1&digits=6&period=30`;
}

/** Ten single-use recovery codes like "K7QD-M2XA". */
export function newRecoveryCodes(count = 10) {
  return Array.from({ length: count }, () => {
    const c = base32(randomBytes(5));
    return `${c.slice(0, 4)}-${c.slice(4, 8)}`;
  });
}

/** Recovery codes are compared case- and dash-insensitively, by hash. */
export function hashRecoveryCode(code) {
  return createHash('sha256').update(String(code).toUpperCase().replace(/[^A-Z2-7]/g, '')).digest('hex');
}
