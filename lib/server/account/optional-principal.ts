import 'server-only';
import type { NextRequest } from 'next/server';
import { authenticate, type Principal } from '../auth';

/**
 * The signed-in user on a permitAll path, or null. Spring's JwtTokenFilter ran on every request, so public
 * endpoints (send-otp, verify) still knew a caller who sent a valid token; an invalid one is simply ignored.
 */
export async function optionalPrincipal(
  req: NextRequest
): Promise<Principal | null> {
  const header = req.headers.get('authorization');
  if (!header?.startsWith('Bearer ')) return null;
  try {
    return await authenticate(req, req.nextUrl.pathname);
  } catch {
    return null;
  }
}
