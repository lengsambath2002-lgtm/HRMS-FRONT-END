import { NextResponse, type NextRequest } from 'next/server';

/**
 * CORS for the HRMS API (was CorsFilter in the Spring backend): the Capacitor app and other allowed
 * origins call /api/** from another origin. NextAuth's own /api/auth/** is left alone.
 * ALLOWED_ORIGINS is comma-separated; "*" allows any origin (as app.cors.allowed-origins=* did).
 */
const allowed = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

function corsHeaders(origin: string | null): Record<string, string> {
  if (!origin || !(allowed.includes('*') || allowed.includes(origin)))
    return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers':
      'Authorization, Content-Type, Accept, Origin, X-Requested-With, Content-Disposition',
    'Access-Control-Expose-Headers': 'Content-Disposition',
    'Access-Control-Max-Age': '3600',
    Vary: 'Origin'
  };
}

export function middleware(req: NextRequest) {
  const headers = corsHeaders(req.headers.get('origin'));
  if (req.method === 'OPTIONS')
    return new NextResponse(null, { status: 204, headers });
  const res = NextResponse.next();
  for (const [k, v] of Object.entries(headers)) res.headers.set(k, v);
  return res;
}

export const config = {
  matcher: ['/api/((?!auth/).*)']
};
