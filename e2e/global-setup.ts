import { chromium, FullConfig } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { createHmac } from 'node:crypto';

/** The current 6-digit authenticator code for a base32 key (RFC 6238: SHA-1, 30 s). */
function totp(secret: string) {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const c of secret.replace(/[\s=]/g, '').toUpperCase())
    bits += abc.indexOf(c).toString(2).padStart(5, '0');
  const key = Buffer.from(
    (bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2))
  );
  const step = Buffer.alloc(8);
  step.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const h = createHmac('sha1', key).update(step).digest();
  const o = h[h.length - 1] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

/** Hours before the saved sign-in (localStorage "tid", a JWT) runs out; 0 if there is none. */
function savedHoursLeft() {
  try {
    const state = JSON.parse(readFileSync('e2e/.auth/admin.json', 'utf8'));
    for (const o of state.origins || [])
      for (const item of o.localStorage || [])
        if (item.name === 'tid' && item.value) {
          const part = item.value.split('.')[1];
          const { exp } = JSON.parse(Buffer.from(part, 'base64url').toString());
          return (exp * 1000 - Date.now()) / 3_600_000;
        }
  } catch {
    /* no saved sign-in */
  }
  return 0;
}

/**
 * Signs in once and saves the session for every test. Credentials come from E2E_USER / E2E_PASS;
 * if the account asks for an authenticator code, set E2E_TOTP_SECRET to the app's key. They may also
 * sit in the git-ignored .env.e2e. A saved session that is still good for an hour is reused, so a run
 * signs in only when it has to.
 */
export default async function globalSetup(config: FullConfig) {
  const base = config.projects[0].use.baseURL!;
  // settings already in the environment win over the file
  if (existsSync('.env.e2e'))
    for (const line of readFileSync('.env.e2e', 'utf8').split('\n')) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
      if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
    }
  if (savedHoursLeft() > 1) {
    console.log('reusing the saved sign-in in e2e/.auth/admin.json');
    return;
  }
  const user = process.env.E2E_USER;
  const pass = process.env.E2E_PASS;
  if (!user || !pass) {
    // no credentials: reuse the session saved by an earlier run, if there is one
    if (existsSync('e2e/.auth/admin.json')) {
      console.log('E2E_USER/E2E_PASS not set: reusing e2e/.auth/admin.json');
      return;
    }
    throw new Error('Set E2E_USER and E2E_PASS');
  }
  mkdirSync('e2e/.auth', { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage();
  await page.goto(base + '/signin', { timeout: 120_000 });
  await page.locator('input[type=text]').first().fill(user);
  await page.locator('input[type=password]').first().fill(pass);
  await page.locator('form button[type=submit]').first().click();
  // second step: the six code boxes in a dialog, when the account has one
  const boxes = page.getByRole('dialog').locator('input');
  const asked = await boxes
    .first()
    .waitFor({ timeout: 20_000 })
    .then(() => true)
    .catch(() => false);
  if (asked) {
    const secret = process.env.E2E_TOTP_SECRET;
    if (!secret)
      throw new Error('This account asks for a code: set E2E_TOTP_SECRET');
    const code = totp(secret);
    // typed like a person: each box moves on to the next
    await boxes.first().click();
    await page.keyboard.type(code, { delay: 80 });
  }
  await page.waitForURL((u) => !u.pathname.startsWith('/signin'), {
    timeout: 120_000
  });
  // the API token lives in localStorage; wait until the app has stored it
  await page.waitForFunction(() => Object.keys(localStorage).length > 0, null, {
    timeout: 60_000
  });
  await page.context().storageState({ path: 'e2e/.auth/admin.json' });
  await browser.close();
}
