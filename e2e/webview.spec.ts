import { test, expect, Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';

/**
 * Every screen inside the mobile app (WebView), opened directly by URL rather than through the
 * menus. Per screen: no crash, no uncaught JS error, nothing wider than the phone, and a screenshot
 * in e2e-results-webview/screens. Set-up screens must say they are done on a computer
 * (lib/device.ts isDesktopOnlyPath).
 */

const SCREENS = [
  '/',
  '/calendar',
  '/checkin',
  '/requests',
  '/approvals',
  '/approval',
  '/profile',
  '/account',
  '/policies',
  '/summary/attendance',
  '/summary/leave',
  '/summary/overtime',
  '/summary/leavems',
  '/summary/calendardep',
  '/attendance-scan',
  '/admin/employees',
  '/admin/organization',
  '/admin/ums',
  '/admin/devicems',
  '/admin/profile-changes',
  '/admin/holiday',
  '/admin/leavems',
  '/admin/otms',
  '/admin/attms',
  '/admin/addOT'
];

// Set-up screens: phones get a "use a computer" message instead (lib/device.ts)
const DESKTOP_ONLY = [
  '/admin/snp',
  '/admin/sdw',
  '/admin/roles',
  '/admin/leavebalances',
  '/admin/leave-ops',
  '/admin/overtime-ops',
  '/admin/attendance-ops'
];

// PHONE_BROWSER=1 (playwright.mobileweb.config.ts): the website in a phone's normal browser, not the app
const PHONE_BROWSER = process.env.PHONE_BROWSER === '1';
// outside outputDir, which Playwright empties each run
const SHOTS = PHONE_BROWSER ? 'e2e-mobileweb-screens' : 'e2e-webview-screens';

function shotName(path: string) {
  return path === '/' ? 'home' : path.slice(1).replace(/\//g, '_');
}

async function open(page: Page, path: string) {
  // dev mode compiles each page on its first visit
  await page.goto(path, { waitUntil: 'domcontentloaded' });
  await page
    .waitForLoadState('networkidle', { timeout: 60_000 })
    .catch(() => {});
  await page.waitForTimeout(1500); // let data-driven layout settle
}

type Problem = { path: string; issue: string };

async function check(
  page: Page,
  path: string,
  problems: Problem[],
  jsErrors: string[]
) {
  const before = jsErrors.length;
  await open(page, path);
  await page.screenshot({
    path: `${SHOTS}/${shotName(path)}.png`,
    fullPage: true
  });

  if (new URL(page.url()).pathname.startsWith('/signin'))
    problems.push({ path, issue: 'sent to /signin (session expired?)' });
  if (await page.getByText(/Application error|Unhandled Runtime Error/).count())
    problems.push({ path, issue: 'crash screen' });
  if (await page.getByText(/^404$|This page could not be found/).count())
    problems.push({ path, issue: '404' });
  // a page that renders nothing (no error, just white) also counts
  if ((await page.locator('body').innerText()).trim().length < 20)
    problems.push({ path, issue: 'blank page' });

  const overflow = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const sw = document.documentElement.scrollWidth;
    if (sw <= vw + 1) return null;
    // the widest offenders, to say what to fix
    const wide = Array.from(document.querySelectorAll<HTMLElement>('body *'))
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return (
          r.width > 0 &&
          r.right > vw + 1 &&
          getComputedStyle(el).position !== 'fixed'
        );
      })
      .slice(0, 3)
      .map(
        (el) =>
          `${el.tagName.toLowerCase()}${
            el.className && typeof el.className === 'string'
              ? '.' + el.className.split(' ').slice(0, 2).join('.')
              : ''
          }`
      );
    return `page is ${sw}px wide on a ${vw}px screen (${wide.join(', ')})`;
  });
  if (overflow) problems.push({ path, issue: overflow });

  for (const e of jsErrors.slice(before))
    problems.push({ path, issue: `JS error: ${e}` });
}

test('WebView: every screen, opened directly', async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  const jsErrors: string[] = [];
  page.on('pageerror', (e) => jsErrors.push(e.message.split('\n')[0]));

  // the page must treat itself as inside the app (or, for the phone-browser run, not)
  await open(page, '/');
  expect(
    await page.evaluate(() => /; wv\)/.test(navigator.userAgent)),
    'WebView user agent'
  ).toBe(!PHONE_BROWSER);

  const problems: Problem[] = [];
  for (const path of SCREENS) await check(page, path, problems, jsErrors);

  for (const path of DESKTOP_ONLY) {
    await check(page, path, problems, jsErrors);
    const text = (
      await page.locator('main, body').first().innerText()
    ).toLowerCase();
    if (!/computer|desktop|កុំព្យូទ័រ/.test(text))
      problems.push({
        path,
        issue: 'set-up screen does not tell the phone user to use a computer'
      });
  }

  console.log(
    problems.length
      ? '\nPROBLEMS\n' +
          problems.map((p) => `  ${p.path}: ${p.issue}`).join('\n')
      : '\nNo problems found'
  );
  expect
    .soft(problems, problems.map((p) => `${p.path}: ${p.issue}`).join('\n'))
    .toHaveLength(0);
});

test('WebView: in-app fixes', async ({ page }) => {
  test.skip(PHONE_BROWSER, 'in-app only');
  mkdirSync(SHOTS, { recursive: true });
  const fails: string[] = [];
  // phone: the avatar opens the Settings page (not a dropdown)
  await open(page, '/');
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.waitForURL('**/account');
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${SHOTS}/fix_settings.png`, fullPage: true });
  for (const label of [
    'My profile',
    'Password and account',
    'Language',
    'Theme',
    'Log out'
  ])
    if (!(await page.getByText(label, { exact: true }).first().count()))
      fails.push(`settings page has no "${label}"`);
  if (await page.getByText('Mobile App', { exact: true }).count())
    fails.push('settings page shows "Mobile App" inside the app');
  if (await page.getByText('Company location', { exact: true }).count())
    fails.push('settings page shows "Company location" on a phone');
  // log out asks first
  await page.getByRole('button', { name: 'Log out' }).click();
  await page.waitForTimeout(600);
  if (!(await page.getByText('Log out of CO-HR on this phone?').count()))
    fails.push('log out does not ask to confirm');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);

  // account dialog: no browser push switch inside the app
  await page.getByRole('button', { name: 'Password and account' }).click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SHOTS}/fix_account.png` });
  if (await page.getByText('Push Notifications').count())
    fails.push('account dialog still shows "Push Notifications"');
  await page.keyboard.press('Escape');

  // notifications: the panel is above the tab bar
  await open(page, '/');
  await page.getByRole('button', { name: 'Notifications' }).click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SHOTS}/fix_notifications.png` });
  const covered = await page.evaluate(() => {
    const el = document.elementFromPoint(innerWidth / 2, innerHeight - 30);
    return !!el?.closest('nav[aria-label]') && !el?.closest('[role=dialog]');
  });
  if (covered) fails.push('tab bar still drawn over the notifications panel');
  await page.keyboard.press('Escape');

  // overtime form: duration has a unit, hint opens on tap
  await open(page, '/requests');
  await page.getByRole('tab', { name: 'Overtime' }).click();
  await page.getByRole('button', { name: 'Request Overtime' }).click();
  await page.waitForTimeout(1500);
  const dialog = page.getByRole('dialog', { name: 'Request Overtime' });
  if (!(await dialog.getByText(/\d+(\.\d+)? day/).count()))
    fails.push('overtime duration has no "day" unit');
  await dialog.getByRole('button', { name: /1 hour = 0\.125 day/ }).tap();
  await page.waitForTimeout(600);
  if (
    !(await page
      .getByText(/1 hour = 0\.125 day/)
      .last()
      .isVisible())
  )
    fails.push('overtime hint does not open on tap');
  await page.screenshot({ path: `${SHOTS}/fix_overtime.png` });
  await page.keyboard.press('Escape');

  // Khmer dates (Chrome has no Khmer date data)
  await page.evaluate(() => localStorage.setItem('lang', 'km'));
  for (const [path, name] of [
    ['/', 'fix_km_summary'],
    ['/checkin', 'fix_km_checkin'],
    ['/summary/attendance', 'fix_km_attendance']
  ]) {
    await open(page, path);
    await page.screenshot({ path: `${SHOTS}/${name}.png` });
  }
  const text = await page.locator('main').first().innerText();
  if (
    /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|Mon|Tue|Wed|Thu|Fri|Sat|Sun)\b/.test(
      text
    )
  )
    fails.push('Khmer attendance page still shows English dates');
  await page.evaluate(() => localStorage.setItem('lang', 'en'));

  console.log(
    fails.length
      ? '\nFIX CHECKS FAILED\n  ' + fails.join('\n  ')
      : '\nAll fix checks passed'
  );
  expect.soft(fails, fails.join('\n')).toHaveLength(0);
});

test('WebView: signed-out screens', async ({ browser }) => {
  mkdirSync(SHOTS, { recursive: true });
  const context = await browser.newContext({
    storageState: { cookies: [], origins: [] },
    userAgent: test.info().project.use.userAgent,
    viewport: { width: 412, height: 915 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true
  });
  const page = await context.newPage();
  const jsErrors: string[] = [];
  page.on('pageerror', (e) => jsErrors.push(e.message.split('\n')[0]));
  const problems: Problem[] = [];
  for (const path of [
    '/signin',
    '/signup',
    '/signup/company',
    '/signup/employee',
    '/term_and_conditions'
  ])
    await check(page, path, problems, jsErrors);
  // the signin check above flags '/signin' itself; that one is expected here
  const real = problems.filter((p) => !p.issue.startsWith('sent to /signin'));
  console.log(
    real.length
      ? '\nPROBLEMS (signed out)\n' +
          real.map((p) => `  ${p.path}: ${p.issue}`).join('\n')
      : '\nSigned-out screens: no problems found'
  );
  expect
    .soft(real, real.map((p) => `${p.path}: ${p.issue}`).join('\n'))
    .toHaveLength(0);
  await context.close();
});

test('Phone browser: what only a browser gets', async ({ page }) => {
  test.skip(!PHONE_BROWSER, 'phone-browser run only');
  mkdirSync(SHOTS, { recursive: true });
  const fails: string[] = [];

  // Settings: "Mobile App" (get the app) is offered in a browser
  await open(page, '/account');
  await page.screenshot({
    path: `${SHOTS}/browser_settings.png`,
    fullPage: true
  });
  if (!(await page.getByText('Mobile App', { exact: true }).count()))
    fails.push('settings page has no "Mobile App" in a phone browser');

  // the account dialog offers browser push notifications
  await page.getByRole('button', { name: 'Password and account' }).click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SHOTS}/browser_account.png` });
  if (!(await page.getByText('Push Notifications').count()))
    fails.push('account dialog has no "Push Notifications" in a phone browser');
  await page.keyboard.press('Escape');

  console.log(
    fails.length
      ? '\nPHONE BROWSER FAILS\n  ' + fails.join('\n  ')
      : '\nPhone-browser checks passed'
  );
  expect.soft(fails, fails.join('\n')).toHaveLength(0);
});
