import { APIRequestContext, request } from '@playwright/test';

export const API = process.env.E2E_API_URL || 'http://localhost:8088/api';

/** An API client signed in as the test user (bearer token from /v1/auth/credentials). */
export async function apiAs(): Promise<APIRequestContext> {
  const anon = await request.newContext();
  const r = await anon.post(`${API}/v1/auth/credentials`, {
    data: { userId: process.env.E2E_USER, password: process.env.E2E_PASS }
  });
  const token = (await r.json()).payload.token;
  await anon.dispose();
  return request.newContext({
    extraHTTPHeaders: { Authorization: `Bearer ${token}` }
  });
}

export const msg = async (r: any) => {
  const d = await r.json().catch(() => ({}));
  return String(d.message || d.detail || '');
};
