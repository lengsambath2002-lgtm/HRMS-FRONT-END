import 'server-only';
import type { NextRequest } from 'next/server';
import { authenticate, type Principal } from './auth';
import { toErrorResponse } from './http';

/**
 * Wraps a route handler with authentication, the admin/team access policy and Spring-shaped errors.
 *
 *   export const GET = route(async (req, { user, params }) => ok(await list(user.orgId)));
 *   export const POST = route.public(async (req) => ...);   // permitAll paths
 */
type Params = Record<string, string | string[]>;

export interface Ctx {
  user: Principal;
  params: Params;
}

type Handler = (req: NextRequest, ctx: Ctx) => Promise<Response>;
type PublicHandler = (
  req: NextRequest,
  ctx: { params: Params }
) => Promise<Response>;

function withAuth(handler: Handler) {
  return async (req: NextRequest, { params }: { params: Params }) => {
    try {
      const user = await authenticate(req, req.nextUrl.pathname);
      return await handler(req, { user, params: params ?? {} });
    } catch (e) {
      return toErrorResponse(e);
    }
  };
}

function open(handler: PublicHandler) {
  return async (req: NextRequest, { params }: { params: Params }) => {
    try {
      return await handler(req, { params: params ?? {} });
    } catch (e) {
      return toErrorResponse(e);
    }
  };
}

/**
 * Every handler reads the Request, so Next.js never caches it. Route files must not set
 * runtime = 'edge': the database driver needs Node.js.
 */
export const route = Object.assign(withAuth, { public: open });
