/**
 * Demo mode (NEXT_PUBLIC_MOCK=1): the app runs without a backend. Every API call made through the
 * axios clients in backend/ is answered here, in the browser, from demo data kept in localStorage,
 * so a demo deployment (for example on Vercel) works end to end and changes stay on that device.
 *
 * Handlers live in lib/mock/handlers/*.ts and register routes with `route()`. Paths are matched
 * after removing the origin and a leading /api, so `/v1/session` matches both
 * `/api/v1/session` and `<API_URL>/v1/session`.
 */

export const MOCK_MODE = process.env.NEXT_PUBLIC_MOCK === '1';

export type Ctx = {
  method: string;
  path: string;
  params: Record<string, string>;
  query: Record<string, string>;
  body: any;
  /** Signed-in demo user's login id, from the Bearer token (null when signed out). */
  userId: string | null;
  /** The request's Authorization header, so merged handlers can call other routes as the same user. */
  auth?: string | null;
};

export type Reply = { status: number; data: any };
type Handler = (ctx: Ctx) => any | Reply | Promise<any | Reply>;

type Route = {
  method: string;
  pattern: RegExp;
  keys: string[];
  handler: Handler;
  /** Works without signing in (sign-in, sign-up, public pages). */
  open: boolean;
};

const routes: Route[] = [];

/**
 * Register a handler. `path` may use :params and a trailing * wildcard, e.g. '/v1/leave/:id'.
 * Return a plain value to send it as the payload of the usual success envelope, or use ok() / fail().
 */
export function route(
  method: string,
  path: string,
  handler: Handler,
  opts: { open?: boolean } = {}
) {
  const keys: string[] = [];
  const src = path
    .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\\\*$|\*$/, '(?<rest>.*)')
    .replace(/:(\w+)/g, (_, k) => {
      keys.push(k);
      return '([^/]+)';
    });
  routes.push({
    method: method.toUpperCase(),
    pattern: new RegExp('^' + src + '/?$'),
    keys,
    handler,
    open: !!opts.open
  });
}

const now = () => new Date().toISOString().slice(0, 23);

/** Success envelope, the same shape the real backend sends. */
export function ok(payload: any = null, message = 'OK'): Reply {
  return {
    status: 200,
    data: { status: true, statusCode: 200, message, payload, date: now() }
  };
}

/** Error envelope with an HTTP status (400, 404, ...). */
export function fail(status: number, message: string): Reply {
  return {
    status,
    data: {
      status: false,
      statusCode: status,
      message,
      payload: null,
      date: now()
    }
  };
}

/** Paged list, as the backend's list endpoints return it. */
export function paged<T>(items: T[], page = 0, size = 20) {
  const p = Math.max(0, Number(page) || 0);
  const s = Math.max(1, Number(size) || 20);
  return {
    items: items.slice(p * s, p * s + s),
    total_count: items.length,
    totalElements: items.length,
    page: p,
    size: s,
    totalPages: Math.ceil(items.length / s)
  };
}

const isReply = (v: any): v is Reply =>
  v &&
  typeof v === 'object' &&
  typeof v.status === 'number' &&
  'data' in v &&
  Object.keys(v).length === 2;

export function normalizePath(
  url: string,
  baseURL?: string
): { path: string; query: Record<string, string> } {
  let full = url || '';
  if (!/^https?:\/\//.test(full) && baseURL)
    full = baseURL.replace(/\/$/, '') + '/' + full.replace(/^\//, '');
  const u = new URL(full, 'http://mock.local');
  let path = decodeURIComponent(u.pathname);
  path = path.replace(/^\/api(?=\/|$)/, '') || '/';
  const query: Record<string, string> = {};
  // a key sent more than once (?id=a&id=b) becomes 'a,b'
  u.searchParams.forEach(
    (v, k) => (query[k] = k in query ? `${query[k]},${v}` : v)
  );
  return { path, query };
}

export function tokenUser(auth?: string | null): string | null {
  const m = /^Bearer\s+mock\.([^.\s]+)\./.exec(auth || '');
  return m ? decodeURIComponent(m[1]) : null;
}

export async function dispatch(
  method: string,
  url: string,
  opts: { baseURL?: string; params?: any; data?: any; auth?: string | null }
): Promise<Reply> {
  const { path, query } = normalizePath(url, opts.baseURL);
  if (opts.params)
    Object.entries(opts.params).forEach(([k, v]) => {
      if (v === undefined || v === null) return;
      query[k] = Array.isArray(v)
        ? v.join(',')
        : typeof v === 'object'
        ? JSON.stringify(v)
        : String(v);
    });
  let body = opts.data;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {}
  }
  if (typeof FormData !== 'undefined' && body instanceof FormData) {
    const o: any = {};
    // a part sent more than once (several "files") becomes an array
    body.forEach((v, k) => {
      if (!(k in o)) o[k] = v;
      else o[k] = Array.isArray(o[k]) ? [...o[k], v] : [o[k], v];
    });
    body = o;
  }
  const userId = tokenUser(opts.auth);
  const m = method.toUpperCase();

  for (const r of routes) {
    if (r.method !== m && r.method !== '*') continue;
    const hit = r.pattern.exec(path);
    if (!hit) continue;
    if (!r.open && !userId) return fail(401, 'Please sign in again.');
    const params: Record<string, string> = {};
    r.keys.forEach((k, i) => (params[k] = decodeURIComponent(hit[i + 1])));
    if (hit.groups?.rest !== undefined) params.rest = hit.groups.rest;
    try {
      const out = await r.handler({
        method: m,
        path,
        params,
        query,
        body,
        userId,
        auth: opts.auth ?? null
      });
      return isReply(out) ? out : ok(out);
    } catch (e: any) {
      console.error('[mock]', m, path, e);
      return fail(500, e?.message || 'Demo data error');
    }
  }

  // Not modelled: answer safely so the screen still renders.
  if (!userId && !/^\/v1\/(auth|setup|company\/lookup)/.test(path))
    return fail(401, 'Please sign in again.');
  if (process.env.NODE_ENV !== 'production')
    console.warn('[mock] no handler for', m, path);
  return m === 'GET' ? ok([]) : ok(body ?? null, 'Saved (demo)');
}
