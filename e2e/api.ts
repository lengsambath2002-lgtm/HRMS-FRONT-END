import { APIRequestContext, request } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';

export const API = process.env.E2E_API_URL || 'http://localhost:8088/api';

/** The bearer token the web app stored on its last sign-in (localStorage "tid" in e2e/.auth/admin.json). */
function savedToken(): string | undefined {
  const file = 'e2e/.auth/admin.json';
  if (!existsSync(file)) return undefined;
  const state = JSON.parse(readFileSync(file, 'utf8'));
  for (const o of state.origins || [])
    for (const item of o.localStorage || [])
      if (item.name === 'tid' && item.value) return item.value;
  return undefined;
}

/**
 * An API client signed in as the test user: the token saved by the last sign-in (global-setup keeps it
 * fresh), or, when there is none, one from /v1/auth/credentials with E2E_USER and E2E_PASS (accounts
 * without an authenticator app only).
 */
export async function apiAs(): Promise<APIRequestContext> {
  let token: string | undefined = savedToken();
  if (!token && process.env.E2E_USER && process.env.E2E_PASS) {
    const anon = await request.newContext();
    const r = await anon.post(`${API}/v1/auth/credentials`, {
      data: { userId: process.env.E2E_USER, password: process.env.E2E_PASS }
    });
    const body = await r.json().catch(() => ({}));
    await anon.dispose();
    token = body?.payload?.token;
    if (!token)
      throw new Error(`Sign-in for the API tests failed (HTTP ${r.status()})`);
  } else if (!token) {
    throw new Error(
      'API tests need E2E_USER and E2E_PASS, or a saved session in e2e/.auth/admin.json'
    );
  }
  return request.newContext({
    extraHTTPHeaders: { Authorization: `Bearer ${token}` }
  });
}

export const msg = async (r: any) => {
  const d = await r.json().catch(() => ({}));
  return String(d.message || d.detail || '');
};
