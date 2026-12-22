import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
const COST = { N: 2 ** 15, r: 8, p: 1 };
const KEY_BYTES = 64;
const options = ({ N, r, p }) => ({ N, r, p, maxmem: 256 * N * r });

// Stored as scrypt$N$r$p$salt$hash, so the cost can be raised later.
export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await derive(password, salt, KEY_BYTES, options(COST));
  return ['scrypt', COST.N, COST.r, COST.p, salt.toString('base64url'), key.toString('base64url')].join('$');
}

export async function verifyPassword(password, stored) {
  try {
    const [scheme, N, r, p, salt, hash] = stored.split('$');
    if (scheme !== 'scrypt') return false;
    const expected = Buffer.from(hash, 'base64url');
    if (expected.length !== KEY_BYTES) return false;
    const key = await derive(password, Buffer.from(salt, 'base64url'), KEY_BYTES, options({ N: Number(N), r: Number(r), p: Number(p) }));
    return timingSafeEqual(key, expected);
  } catch {
    return false; // malformed hash
  }
}
