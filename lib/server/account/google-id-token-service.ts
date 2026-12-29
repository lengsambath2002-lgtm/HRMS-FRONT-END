import 'server-only';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { ApiError, badRequest, notFound } from '../http';
import { authConfig } from './config';

/**
 * Port of auth/service/GoogleIdTokenService: verifies "Sign in with Google" ID tokens against Google's
 * public keys (JWKS, cached by jose), the issuer, the expiry and our OAuth client ID (GOOGLE_CLIENT_ID).
 */
export interface GoogleIdentity {
  subject: string;
  email: string;
  name: string | null;
  picture: string | null;
}

const JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/oauth2/v3/certs')
);

export const isEnabled = () => authConfig.googleClientId !== '';

export async function verify(
  idToken: string | null | undefined
): Promise<GoogleIdentity> {
  if (!isEnabled()) throw notFound('Sign in with Google is not enabled.');
  if (idToken == null || idToken.trim() === '')
    throw badRequest('Google sign-in token is missing.');

  let payload: Record<string, unknown>;
  try {
    ({ payload } = await jwtVerify(idToken.trim(), JWKS, {
      issuer: ['accounts.google.com', 'https://accounts.google.com'],
      audience: authConfig.googleClientId,
      algorithms: ['RS256'],
      clockTolerance: 300 // GoogleIdTokenVerifier's default allowance for clock skew
    }));
  } catch (e) {
    // Malformed token, or Google's key endpoint could not be reached
    console.warn(
      `[auth] Google ID token could not be verified: ${(e as Error)?.message}`
    );
    throw new ApiError(401, 'Google sign-in failed. Please try again.');
  }
  const email = typeof payload.email === 'string' ? payload.email : null;
  const verified =
    payload.email_verified === true || payload.email_verified === 'true';
  if (email == null || email.trim() === '' || !verified) {
    throw new ApiError(
      401,
      "Your Google account's email address is not verified."
    );
  }
  return {
    subject: String(payload.sub ?? ''),
    email: email.trim().toLowerCase(),
    name: typeof payload.name === 'string' ? payload.name : null,
    picture: typeof payload.picture === 'string' ? payload.picture : null
  };
}
