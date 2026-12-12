/**
 * Demo mode entry point: `installMock(client)` makes an axios client answer from lib/mock
 * instead of the network when NEXT_PUBLIC_MOCK=1. Does nothing otherwise.
 */
import type {
  AxiosInstance,
  AxiosResponse,
  InternalAxiosRequestConfig
} from 'axios';
import { dispatch, MOCK_MODE } from './core';
import './handlers';

export { MOCK_MODE } from './core';
export { resetMockData } from './db';

function headerOf(
  config: InternalAxiosRequestConfig,
  name: string
): string | null {
  const h: any = config.headers;
  if (!h) return null;
  const v =
    typeof h.get === 'function'
      ? h.get(name)
      : h[name] ?? h[name.toLowerCase()];
  return v ? String(v) : null;
}

/** Bearer token from the request, or the one the app keeps in localStorage. */
function authOf(config: InternalAxiosRequestConfig): string | null {
  const h = headerOf(config, 'Authorization');
  if (h && /mock\./.test(h)) return h;
  if (typeof window !== 'undefined') {
    const t = localStorage.getItem('tid');
    if (t) return `Bearer ${t}`;
  }
  return h;
}

export async function mockAdapter(
  config: InternalAxiosRequestConfig
): Promise<AxiosResponse> {
  // a short pause so loading states show the way they do against a server
  await new Promise((r) => setTimeout(r, 120 + Math.random() * 180));
  const reply = await dispatch(config.method || 'get', config.url || '', {
    baseURL: config.baseURL,
    params: config.params,
    data: config.data,
    auth: authOf(config)
  });
  const response: AxiosResponse = {
    data: reply.data,
    status: reply.status,
    statusText: reply.status < 400 ? 'OK' : 'Error',
    headers: {},
    config,
    request: {}
  };
  const valid = config.validateStatus
    ? config.validateStatus(reply.status)
    : reply.status < 400;
  if (valid) return response;
  const err: any = new Error(
    reply.data?.message || `Request failed with status code ${reply.status}`
  );
  err.isAxiosError = true;
  err.config = config;
  err.response = response;
  err.status = reply.status;
  err.code = reply.status >= 500 ? 'ERR_BAD_RESPONSE' : 'ERR_BAD_REQUEST';
  err.toJSON = () => ({ message: err.message, status: reply.status });
  throw err;
}

export function installMock<T extends AxiosInstance>(client: T): T {
  if (MOCK_MODE) client.defaults.adapter = mockAdapter as any;
  return client;
}

/** For code that calls fetch() directly (file upload/download): answer from the mock in demo mode. */
export async function mockFetch(
  url: string,
  init: RequestInit = {}
): Promise<Response> {
  const auth =
    (init.headers as any)?.Authorization ||
    (init.headers as any)?.authorization ||
    null;
  const reply = await dispatch(init.method || 'GET', url, {
    data: init.body,
    auth:
      auth ||
      (typeof window !== 'undefined' && localStorage.getItem('tid')
        ? `Bearer ${localStorage.getItem('tid')}`
        : null)
  });
  return new Response(JSON.stringify(reply.data), {
    status: reply.status,
    headers: { 'Content-Type': 'application/json' }
  });
}
