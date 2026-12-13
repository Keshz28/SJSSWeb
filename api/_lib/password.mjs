// Password and token primitives on Node's crypto module (copied from sjss-accounts).
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

// OWASP-recommended scrypt cost: N=2^17, r=8, p=1. Parameters are stored with each
// hash so they can be raised later without a migration.
const LOG_N = 17, R = 8, P = 1, KEY_LENGTH = 32;

function derive(password, salt, logN, r, p) {
  return new Promise((resolve, reject) =>
    scrypt(password.normalize('NFKC'), salt, KEY_LENGTH, { N: 2 ** logN, r, p, maxmem: 256 * 1024 * 1024 },
      (error, key) => (error ? reject(error) : resolve(key))),
  );
}

/** Format: scrypt$<logN>$<r>$<p>$<salt base64url>$<hash base64url> */
export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await derive(password, salt, LOG_N, R, P);
  return ['scrypt', LOG_N, R, P, salt.toString('base64url'), key.toString('base64url')].join('$');
}

export async function verifyPassword(password, stored) {
  const [scheme, logN, r, p, salt, hash] = String(stored).split('$');
  if (scheme !== 'scrypt' || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'base64url');
  const actual = await derive(password, Buffer.from(salt, 'base64url'), Number(logN), Number(r), Number(p));
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** A random 256-bit token for cookies and email links. */
export function newToken() {
  return randomBytes(32).toString('base64url');
}

/** Only this SHA-256 hash is stored, so a database leak reveals no usable tokens. */
export function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}
