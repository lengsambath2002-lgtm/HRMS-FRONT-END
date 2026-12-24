import { test, expect, Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

/**
 * The website on a computer (1440x900), every screen opened directly by URL. Per screen it records
 * what is broken (crash, 404, blank, wider than the screen, uncaught JS error, failed API call) and
 * what could be better (console errors, slow load, unnamed buttons, unlabeled fields, images
 * without alt text), with a screenshot. Results: e2e-web-screens/audit.json.
 * Broken things fail the test; the rest is reported for review.
 */

const SCREENS = [
  '/',
  '/calendar',
  '/requests',
  '/requests?type=overtime',
  '/requests?type=forms',
  '/approvals',
  '/board',
  '/admin/requests',
  '/admin/signups',
  '/admin/company',
  '/setup',
  '/checkin-display',
  '/profile',
  '/account',
  '/summary/attendance',
  '/admin/employees',
  '/admin/organization',
  '/admin/profile-changes',
  '/admin/leavems',
  '/admin/otms',
  '/admin/attms',
  '/admin/snp',
  '/admin/snp?tab=company',
  '/admin/snp?tab=work',
  '/admin/snp?tab=org',
  '/admin/snp?tab=forms',
  '/admin/snp?tab=roles',
  '/admin/snp?tab=leave&sub=balances',
  '/admin/snp?tab=leave&sub=entitlements',
  '/admin/snp?tab=leave&sub=types',
  '/admin/snp?tab=leave&sub=policy',
  '/admin/snp?tab=overtime&sub=balances',
  '/admin/snp?tab=overtime&sub=workingdays',
  '/admin/snp?tab=overtime&sub=jobtypes',
  '/admin/snp?tab=overtime&sub=jobpeople',
  '/admin/snp?tab=overtime&sub=policy',
  '/admin/snp?tab=overtime&sub=payroll',
  '/admin/snp?tab=attendance&sub=schedules',
  '/admin/snp?tab=attendance&sub=people',
  '/admin/snp?tab=attendance&sub=exceptions',
  '/admin/snp?tab=attendance&sub=methods',
  '/admin/snp?tab=attendance&sub=policy',
  '/admin/snp?tab=org&sub=jobs',
  '/admin/snp?tab=org&sub=workflows',
  '/platform/companies',
  '/checkin', // phone only: a computer should get "use your phone"
  '/term_and_conditions'
];

const SIGNED_OUT = [
  '/signin',
  '/signup',
  '/signup/company',
  '/signup/employee'
];

const OUT = 'e2e-web-screens'; // outside outputDir, which Playwright empties each run
const SLOW_MS = 8000;

type Finding = {
  path: string;
  broken: string[];
  improve: string[];
  loadMs: number;
  console: string[];
  failedApi: string[];
};

function shotName(path: string) {
  return path === '/' ? 'home' : path.slice(1).replace(/[/?&=]/g, '_');
}

async function audit(
  page: Page,
  path: string,
  sink: { console: string[]; api: string[]; js: string[] }
) {
  const c0 = sink.console.length,
    a0 = sink.api.length,
    j0 = sink.js.length;
  const f: Finding = {
    path,
    broken: [],
    improve: [],
    loadMs: 0,
    console: [],
    failedApi: []
  };

  const t0 = Date.now();
  await page.goto(path, { waitUntil: 'domcontentloaded' });
  await page
    .waitForLoadState('networkidle', { timeout: 60_000 })
    .catch(() => {});
  f.loadMs = Date.now() - t0;
  await page.waitForTimeout(1200);
  await page.screenshot({
    path: `${OUT}/${shotName(path)}.png`,
    fullPage: true
  });

  const body = (await page.locator('body').innerText()).trim();
  const here = new URL(page.url()).pathname;
  if (here.startsWith('/signin') && !path.startsWith('/signin'))
    f.broken.push('sent to /signin (session expired?)');
  if (/Application error|Unhandled Runtime Error/.test(body))
    f.broken.push('crash screen');
  if (/This page could not be found|^404$/m.test(body)) f.broken.push('404');
  if (body.length < 20) f.broken.push('blank page');
  if (/\[object Object\]|undefined undefined|\bNaN\b|Invalid Date/.test(body))
    f.broken.push(
      'shows raw data: ' +
        (body.match(
          /.{0,30}(\[object Object\]|undefined undefined|\bNaN\b|Invalid Date).{0,30}/
        )?.[0] ?? '')
    );
  if (/\b[a-z]+\.[a-z][A-Za-z]+\b/.test(body)) {
    // a missing translation shows its key, e.g. "sumc.total"
    const keys = Array.from(
      new Set(
        body.match(
          /\b(?:nav|common|sumc|profile|list|appr|rf|notif|org|cal|access|device|demo|confirm|a11y)\.[a-z][A-Za-z]+\b/g
        ) ?? []
      )
    );
    if (keys.length)
      f.broken.push('untranslated keys: ' + keys.slice(0, 5).join(', '));
  }

  const ux = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const overflow = document.documentElement.scrollWidth > vw + 1;
    const visible = (el: Element) => {
      const r = (el as HTMLElement).getBoundingClientRect();
      const s = getComputedStyle(el);
      return (
        r.width > 0 &&
        r.height > 0 &&
        s.visibility !== 'hidden' &&
        s.display !== 'none'
      );
    };
    const name = (el: Element) =>
      (
        el.getAttribute('aria-label') ||
        el.getAttribute('title') ||
        (el as HTMLElement).innerText ||
        ''
      ).trim() ||
      (el.getAttribute('aria-labelledby') ? 'x' : '') ||
      (el.querySelector('img[alt]:not([alt=""])') ? 'x' : '') ||
      (el.querySelector('svg title') ? 'x' : '');
    const unnamedButtons = Array.from(
      document.querySelectorAll('button, [role=button], a[href]')
    )
      .filter(visible)
      .filter((el) => !name(el))
      .map((el) => el.outerHTML.slice(0, 90));
    const unlabeled = Array.from(
      document.querySelectorAll(
        'input:not([type=hidden]):not([type=checkbox]):not([type=radio]), select, textarea'
      )
    )
      .filter(visible)
      .filter((el) => {
        const id = el.getAttribute('id');
        return !(
          el.getAttribute('aria-label') ||
          el.getAttribute('aria-labelledby') ||
          el.getAttribute('title') ||
          (id && document.querySelector(`label[for="${CSS.escape(id)}"]`)) ||
          el.closest('label')
        );
      })
      .map(
        (el) =>
          `${el.tagName.toLowerCase()}[placeholder="${
            el.getAttribute('placeholder') ?? ''
          }"]`
      );
    const noAlt = Array.from(
      document.querySelectorAll('img:not([alt])')
    ).filter(visible).length;
    const smallText = Array.from(document.querySelectorAll('body *'))
      .filter(
        (el) =>
          el.childNodes.length &&
          Array.from(el.childNodes).some(
            (n) => n.nodeType === 3 && n.textContent!.trim()
          )
      )
      .filter(visible)
      .filter((el) => parseFloat(getComputedStyle(el).fontSize) < 11).length;
    const h1 = document.querySelectorAll('h1').length;
    return {
      overflow,
      unnamedButtons,
      unlabeled,
      noAlt,
      smallText,
      h1,
      title: document.title
    };
  });

  if (ux.overflow) f.broken.push('page wider than the screen');
  if (f.loadMs > SLOW_MS)
    f.improve.push(
      `slow: ${(f.loadMs / 1000).toFixed(1)} s until the network is quiet`
    );
  if (ux.unnamedButtons.length)
    f.improve.push(
      `${
        ux.unnamedButtons.length
      } buttons/links without a name: ${ux.unnamedButtons
        .slice(0, 2)
        .join(' | ')}`
    );
  if (ux.unlabeled.length)
    f.improve.push(
      `${ux.unlabeled.length} fields without a label: ${ux.unlabeled
        .slice(0, 3)
        .join(', ')}`
    );
  if (ux.noAlt) f.improve.push(`${ux.noAlt} images without alt text`);
  if (ux.smallText > 3)
    f.improve.push(`${ux.smallText} text elements smaller than 11px`);
  if (ux.h1 === 0)
    f.improve.push('no <h1> (page has no main heading for screen readers)');
  if (!ux.title || ux.title === 'E-HRMS')
    f.improve.push(`browser tab title is just "${ux.title}"`);

  f.console = Array.from(new Set(sink.console.slice(c0))).slice(0, 5);
  f.failedApi = Array.from(new Set(sink.api.slice(a0))).slice(0, 8);
  for (const e of sink.js.slice(j0)) f.broken.push('JS error: ' + e);
  if (f.failedApi.length)
    f.broken.push(`${f.failedApi.length} API calls failed`);
  if (f.console.length) f.improve.push(`${f.console.length} console errors`);
  return f;
}

function wire(page: Page) {
  const sink = {
    console: [] as string[],
    api: [] as string[],
    js: [] as string[]
  };
  page.on('pageerror', (e) =>
    sink.js.push(e.message.split('\n')[0].slice(0, 160))
  );
  page.on('console', (m) => {
    if (m.type() === 'error')
      sink.console.push(m.text().split('\n')[0].slice(0, 160));
  });
  page.on('response', (r) => {
    const u = r.url();
    if (r.status() >= 400 && /:8088\/|\/api\//.test(u) && !/\/_next\//.test(u))
      sink.api.push(
        `${r.status()} ${r.request().method()} ${
          u.replace(/^https?:\/\/[^/]+/, '').split('?')[0]
        }`
      );
  });
  return sink;
}

function report(name: string, findings: Finding[]) {
  writeFileSync(`${OUT}/${name}.json`, JSON.stringify(findings, null, 2));
  const lines = findings
    .filter((f) => f.broken.length || f.improve.length)
    .map((f) =>
      [
        `${f.path}  (${(f.loadMs / 1000).toFixed(1)} s)`,
        ...f.broken.map((b) => '   BROKEN  ' + b),
        ...f.failedApi.map((a) => '           ' + a),
        ...f.improve.map((i) => '   improve ' + i),
        ...f.console.map((c) => '           console: ' + c)
      ].join('\n')
    );
  console.log(
    `\n=== ${name}: ${findings.length} screens ===\n` + lines.join('\n')
  );
}

test('Web (computer): every screen', async ({ page }) => {
  test.setTimeout(30 * 60_000);
  mkdirSync(OUT, { recursive: true });
  const sink = wire(page);
  const findings: Finding[] = [];
  for (const path of SCREENS) findings.push(await audit(page, path, sink));

  // phone-only screen must say so on a computer
  const checkin = findings.find((f) => f.path === '/checkin')!;
  await page.goto('/checkin');
  await page.waitForTimeout(2000);
  const text = (
    await page.locator('main, body').first().innerText()
  ).toLowerCase();
  if (!/phone|ទូរស័ព្ទ/.test(text))
    checkin.broken.push('check-in on a computer does not say to use a phone');

  report('audit', findings);
  const broken = findings.filter((f) => f.broken.length);
  expect
    .soft(broken.map((f) => `${f.path}: ${f.broken.join('; ')}`))
    .toEqual([]);
});

test.describe('signed out', () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  test('Web (computer): signed-out screens', async ({ page }) => {
    mkdirSync(OUT, { recursive: true });
    const sink = wire(page);
    const findings: Finding[] = [];
    for (const path of SIGNED_OUT) findings.push(await audit(page, path, sink));
    report('audit-signed-out', findings);
    const broken = findings.filter((f) => f.broken.length);
    expect
      .soft(broken.map((f) => `${f.path}: ${f.broken.join('; ')}`))
      .toEqual([]);
  });
});
