import 'server-only';
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual
} from 'crypto';
import { authConfig } from './config';

/**
 * Port of auth/service/TotpService: authenticator-app codes (RFC 6238: HMAC-SHA1, 30-second steps,
 * 6 digits). Secrets are stored AES-256-GCM encrypted: base64(iv[12] || ciphertext || tag[16]) with
 * key = SHA-256(app.auth.totp-key, default jwt.secret) — the same bytes Java's Cipher wrote, so
 * secrets saved by Spring decrypt here.
 */
export const STEP_SECONDS = 30;
const DIGITS = 6;
const WINDOW = 1;
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

let cachedKey: { material: string; key: Buffer } | null = null;
function key(): Buffer {
  const material = authConfig.totpKey;
  if (!cachedKey || cachedKey.material !== material) {
    cachedKey = {
      material,
      key: createHash('sha256').update(material, 'utf8').digest()
    };
  }
  return cachedKey.key;
}

/** A new random secret (160 bits), Base32. */
export function newSecret(): string {
  return base32(randomBytes(20));
}

const enc = (s: string) =>
  encodeURIComponent(s).replace(
    /[!'()~]/g,
    (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase()
  );

/** The link a QR code carries; the app shows "issuer (account)". */
export function otpauthUri(
  issuer: string,
  account: string,
  secret: string
): string {
  const label = enc(issuer) + ':' + enc(account);
  return `otpauth://totp/${label}?secret=${secret}&issuer=${enc(
    issuer
  )}&algorithm=SHA1&digits=${DIGITS}&period=${STEP_SECONDS}`;
}

/** The time step the code belongs to, or -1 when it is wrong; a step at or before lastUsedStep is refused. */
export function verify(
  secret: string | null,
  code: string | null | undefined,
  lastUsedStep: number,
  nowSeconds = Math.floor(Date.now() / 1000)
): number {
  if (secret == null || code == null) return -1;
  const c = code.replace(/\s/g, '');
  if (!/^\d{6}$/.test(c)) return -1;
  let k: Buffer;
  try {
    k = unbase32(secret);
  } catch {
    return -1;
  }
  const now = Math.floor(nowSeconds / STEP_SECONDS);
  for (let step = now - WINDOW; step <= now + WINDOW; step++) {
    if (step <= lastUsedStep) continue;
    const expected = Buffer.from(codeFor(k, step), 'ascii');
    const given = Buffer.from(c, 'ascii');
    if (expected.length === given.length && timingSafeEqual(expected, given))
      return step;
  }
  return -1;
}

export function codeFor(k: Buffer, step: number): string {
  const msg = Buffer.alloc(8);
  msg.writeBigInt64BE(BigInt(step));
  const h = createHmac('sha1', k).update(msg).digest();
  const o = h[h.length - 1] & 0x0f;
  const bin =
    ((h[o] & 0x7f) << 24) |
    ((h[o + 1] & 0xff) << 16) |
    ((h[o + 2] & 0xff) << 8) |
    (h[o + 3] & 0xff);
  return String(bin % 10 ** DIGITS).padStart(DIGITS, '0');
}

export function encrypt(secret: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(), iv);
  const ct = Buffer.concat([
    c.update(Buffer.from(secret, 'ascii')),
    c.final(),
    c.getAuthTag()
  ]);
  return Buffer.concat([iv, ct]).toString('base64');
}

/** Null when the stored value cannot be read (for example after the key changed). */
export function decrypt(stored: string | null | undefined): string | null {
  if (stored == null) return null;
  try {
    const all = Buffer.from(stored, 'base64');
    if (all.length < 12 + 16) return null;
    const iv = all.subarray(0, 12);
    const tag = all.subarray(all.length - 16);
    const ct = all.subarray(12, all.length - 16);
    const d = createDecipheriv('aes-256-gcm', key(), iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(ct), d.final()]).toString('ascii');
  } catch {
    return null;
  }
}

export function base32(data: Uint8Array): string {
  let out = '';
  let buffer = 0;
  let bits = 0;
  for (const b of data) {
    buffer = ((buffer << 8) | b) & 0xffff;
    bits += 8;
    while (bits >= 5) {
      out += BASE32[(buffer >> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32[(buffer << (5 - bits)) & 31];
  return out;
}

export function unbase32(s: string): Buffer {
  const input = s.replace(/=/g, '').replace(/ /g, '').toUpperCase();
  const out = Buffer.alloc(Math.floor((input.length * 5) / 8));
  let buffer = 0;
  let bits = 0;
  let i = 0;
  for (const ch of input) {
    const v = BASE32.indexOf(ch);
    if (v < 0) throw new Error('Not Base32');
    buffer = ((buffer << 5) | v) & 0xffff;
    bits += 5;
    if (bits >= 8) {
      out[i++] = (buffer >> (bits - 8)) & 0xff;
      bits -= 8;
    }
  }
  return out;
}
