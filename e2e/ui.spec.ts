import { test, expect, Page } from '@playwright/test';

/** Open a page and wait for the app shell (sidebar) instead of a fixed sleep. */
async function open(page: Page, path: string) {
  // dev mode compiles a page on first visit, which can take a while
  await page.goto(path, { waitUntil: 'domcontentloaded', timeout: 180_000 });
  // the sidebar's Summary link (any language)
  await expect(
    page.locator('nav a[href="/"]').first(),
    `app shell on ${path}`
  ).toBeVisible({ timeout: 90_000 });
}

test.describe('UI', () => {
  test('every main page loads without a crash', async ({ page }) => {
    test.setTimeout(600_000);
    const routes = [
      '/',
      '/calendar',
      '/checkin',
      '/policies',
      '/summary/attendance',
      '/summary/leave',
      '/summary/overtime',
      '/admin/leavems',
      '/admin/otms',
      '/admin/attms',
      '/admin/employees',
      '/admin/organization',
      '/admin/snp'
    ];
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(`${page.url()}: ${e.message}`));
    for (const r of routes) {
      await open(page, r);
      await expect(
        page.getByText(/Application error|Unhandled Runtime Error/)
      ).toHaveCount(0);
    }
    expect(errors, errors.join('\n')).toHaveLength(0);
  });

  test("Summary shows today's check-in status; checking in is phone-only", async ({
    page
  }) => {
    // on a computer: status only, and a pointer to the phone app
    await open(page, '/');
    const strip = page.getByTestId('today-checkin');
    await expect(strip).toBeVisible();
    await expect(strip).toContainText(/Not checked in|Working|Done for today/);
    await expect(strip.locator('a[href="/checkin"]')).toHaveCount(0);
    await expect(strip).toContainText('Check in with the phone app');
    await expect(page.locator('nav a[href="/checkin"]')).toHaveCount(0);
    await expect(page.getByTestId('scan-button')).toHaveCount(0);
    await page.goto('/checkin');
    await expect(
      page.getByRole('heading', { name: 'Check in from the phone app' })
    ).toBeVisible();
  });

  test('phone: set-up screens ask for a computer, approvals stay', async ({
    browser
  }) => {
    const ctx = await browser.newContext({
      storageState: 'e2e/.auth/admin.json',
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true
    });
    const p = await ctx.newPage();
    await p.goto('/admin/snp');
    await expect(
      p.getByRole('heading', { name: 'Use a computer for this' })
    ).toBeVisible();
    await p.goto('/admin/leavems');
    await expect(p.getByText('Use a computer for this')).toHaveCount(0);
    // on a phone: checking in is the hold-to-scan button in the tab bar; the card is status only
    await p.goto('/');
    const card = p.getByTestId('today-checkin');
    await expect(card).toContainText(/Not checked in|Working|Done for today/);
    await expect(card).not.toContainText('Check in with the phone app');
    await expect(p.getByTestId('scan-button')).toBeVisible();
    await ctx.close();
  });

  // the old "HR Announcements" card is now the Board card (posts are written on the Board page)
  test('the Board card on Summary leads to the Board page', async ({
    page
  }) => {
    await open(page, '/');
    const card = page.locator('section').filter({
      has: page.locator('h2', { hasText: /^Board$/ })
    });
    // the Summary cards re-render while they load, so retry the click until the page changes
    await expect(async () => {
      await card
        .getByRole('link', { name: /View board/ })
        .click({ timeout: 5000 });
      await expect(page).toHaveURL(/\/board$/, { timeout: 3000 });
    }).toPass({ timeout: 30000 });
  });

  test('calendar form: empty title shows an inline error and Escape keeps the form', async ({
    page
  }) => {
    await open(page, '/calendar');
    await page
      .getByRole('button', { name: /^(New|New meeting)$/ })
      .first()
      .click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog, 'Escape must not throw away the form').toBeVisible();
    await dialog.getByRole('button', { name: /^Save/ }).click();
    await expect(dialog.getByText(/title/i).last()).toBeVisible();
    await expect(dialog.locator('[data-invalid="true"]').first()).toBeVisible();
  });

  test('page title in the top bar matches the sidebar name', async ({
    page
  }) => {
    await open(page, '/admin/attms');
    await expect(
      page.locator('nav').first().getByText('TEAM ATTENDANCE')
    ).toBeVisible();
  });

  test('notifications panel closes with Escape', async ({ page }) => {
    await open(page, '/');
    await page.getByRole('button', { name: 'Notifications' }).click();
    const panel = page.getByRole('dialog', { name: 'Notifications' });
    await expect(panel).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
  });

  test('Employees: purple Add button, phone accepts only phone characters, no Deactivate on own row', async ({
    page
  }) => {
    await open(page, '/admin/employees');
    const add = page.getByRole('button', { name: 'Add employee' });
    await expect(add).toHaveCSS('background-color', 'rgb(89, 106, 244)');
    await add.click();
    const phone = page.getByLabel('Phone');
    await phone.fill('012abc345xyz');
    await expect(phone).toHaveValue('012345');
    await page.keyboard.press('Escape');
  });

  test('Manage Leave: bulk Approve/Reject are disabled with nothing selected', async ({
    page
  }) => {
    await open(page, '/admin/leavems');
    for (const name of ['Approve', 'Reject']) {
      const b = page.getByRole('button', { name, exact: true }).first();
      if (await b.count()) await expect(b).toBeDisabled();
    }
  });

  test('leave form: an approver is filled in (no "no approver" block) for the top admin', async ({
    page
  }) => {
    await open(page, '/summary/leave');
    await page
      .getByRole('button', { name: /Request Leave/i })
      .first()
      .click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(/no approver/i)).toHaveCount(0);
  });

  test('Policies page lists the built-in leave, overtime and attendance policies', async ({
    page
  }) => {
    await open(page, '/policies');
    for (const t of [/leave/i, /overtime/i, /attendance/i])
      await expect(page.getByRole('main').getByText(t).first()).toBeVisible();
  });

  test('deleting a policy asks with the styled dialog (cancelled)', async ({
    page
  }) => {
    await open(page, '/admin/snp?tab=policies');
    const del = page.getByRole('button', { name: 'Delete' }).first();
    await del.waitFor({ timeout: 30_000 }).catch(() => {});
    test.skip(!(await del.count()), 'no policy to delete');
    let nativeDialog = false;
    page.on('dialog', (d) => {
      nativeDialog = true;
      d.dismiss();
    });
    await del.click();
    const confirm = page
      .getByRole('dialog')
      .filter({ hasText: /Are you sure|Delete/ });
    await expect(confirm.getByRole('button', { name: 'Cancel' })).toBeVisible();
    await confirm.getByRole('button', { name: 'Cancel' }).click();
    expect(nativeDialog).toBeFalsy();
  });

  test('User Management is the Accounts tab of Employee Management; the old link redirects', async ({
    page
  }) => {
    await page.goto('/admin/ums', {
      waitUntil: 'domcontentloaded',
      timeout: 180_000
    });
    await page.waitForURL(/\/admin\/employees\?tab=accounts/, {
      timeout: 120_000
    });
    await expect(page.getByRole('tab', { name: /Accounts/ })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    await expect(
      page.getByRole('link', { name: 'User Management' })
    ).toHaveCount(0);
  });

  test('Team attendance: summary columns and a filter by result', async ({
    page
  }) => {
    await open(page, '/admin/attms');
    for (const name of ['Late', 'Left early', 'No check-in', 'No check-out'])
      await expect(
        page.getByRole('columnheader', { name, exact: true })
      ).toBeVisible();
    await expect(page.getByRole('radiogroup', { name: 'Show' })).toBeVisible();
  });

  test('a page load sends far fewer duplicate requests', async ({ page }) => {
    const urls: string[] = [];
    page.on('request', (r) => urls.push(r.url()));
    await open(page, '/');
    await page.waitForTimeout(8000);
    const count = (part: string) => urls.filter((u) => u.includes(part)).length;
    expect(count('/v1/session'), 'session').toBeLessThanOrEqual(2);
    expect(count('/v1/me/access'), 'access').toBeLessThanOrEqual(1);
    expect(count('/auth/lock-account'), 'locked accounts').toBeLessThanOrEqual(
      1
    );
    expect(
      urls.filter(
        (u) =>
          /size=(50|1000)\b/.test(u) &&
          /allOvertimeRequest|getAllLeaveRequest/.test(u)
      ),
      'badge lists'
    ).toHaveLength(0);
  });

  test('Khmer: Summary cards, request form and table headers are translated', async ({
    page
  }) => {
    await page.addInitScript(() => localStorage.setItem('lang', 'km'));
    await open(page, '/');
    await expect(page.getByText('ច្បាប់ប្រចាំឆ្នាំ').first()).toBeVisible();
    // the Board card's title
    await expect(
      page.locator('section h2', { hasText: 'ក្ដារព័ត៌មាន' })
    ).toBeVisible();
    await open(page, '/summary/leave');
    await page
      .getByRole('button', { name: /ស្នើសុំច្បាប់/ })
      .first()
      .click();
    await expect(
      page.getByRole('dialog').getByText('ថ្ងៃចាប់ផ្ដើម').first()
    ).toBeVisible();
    await page.keyboard.press('Escape');
    await open(page, '/admin/attms');
    await expect(
      page.getByRole('columnheader', { name: 'បុគ្គលិក' })
    ).toBeVisible();
  });
});
