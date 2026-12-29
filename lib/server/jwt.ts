import 'server-only';
import { SignJWT, jwtVerify } from 'jose';
import { env } from './env';

/**
 * The HRMS access token, compatible with the Spring backend (jjwt 0.9.1, HS512). jjwt treats the
 * jwt.secret string as base64 and signs with the decoded bytes, so the same is done here: tokens
 * issued by either backend are accepted by the other during the cutover.
 *
 * Claims: sub and username = login ID, useInttId = organization ID, iat, exp.
 */
export const TOKEN_VALIDITY_SECONDS = 7 * 24 * 60 * 60;

let key: Uint8Array | null = null;
function secretKey(): Uint8Array {
  if (!key) key = new Uint8Array(Buffer.from(env.jwtSecret, 'base64'));
  return key;
}

export interface TokenClaims {
  username: string;
  useInttId: string;
  issuedAt: Date;
}

export async function generateToken(
  loginId: string,
  orgId: string,
  validitySeconds = TOKEN_VALIDITY_SECONDS
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({ username: loginId, useInttId: orgId })
    .setProtectedHeader({ alg: 'HS512' })
    .setSubject(loginId)
    .setIssuedAt(now)
    .setExpirationTime(now + validitySeconds)
    .sign(secretKey());
}

/** Claims of a valid, unexpired token, or null (malformed, tampered with, expired). */
export async function verifyToken(token: string): Promise<TokenClaims | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey(), {
      algorithms: ['HS512']
    });
    if (typeof payload.username !== 'string') return null;
    return {
      username: payload.username,
      useInttId: String(payload.useInttId ?? ''),
      issuedAt: new Date((payload.iat ?? 0) * 1000)
    };
  } catch {
    return null;
  }
}
