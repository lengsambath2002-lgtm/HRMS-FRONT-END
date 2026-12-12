import { chromium, FullConfig } from '@playwright/test';
import { existsSync, mkdirSync } from 'node:fs';

/** Signs in once and saves the session for every test. Credentials come from E2E_USER / E2E_PASS. */
export default async function globalSetup(config: FullConfig) {
  const base = config.projects[0].use.baseURL!;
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
