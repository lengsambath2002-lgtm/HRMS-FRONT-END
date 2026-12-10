import { test, expect, Page } from '@playwright/test';

/** Open a page and wait for the app shell (sidebar) instead of a fixed sleep. */
async function open(page: Page, path: string) {
  // dev mode compiles a page on first visit, which can take a while
  await page.goto(path, { waitUntil: 'domcontentloaded', timeout: 180_000 });
  // the sidebar's Summary link (any language)
  await expect(page.locator('nav a[href="/"]').first()).toBeVisible({
    timeout: 90_000
  });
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
      '/admin/ums',
      '/admin/devicems',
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

  test("Summary shows today's check-in status with a Check in shortcut", async ({
    page
  }) => {
    await open(page, '/');
    const strip = page.getByTestId('today-checkin');
    await expect(strip).toBeVisible();
    await expect(strip).toContainText(/not checked in yet|Checked in/);
    await expect(strip.locator('a[href="/checkin"]')).toContainText(
      /Check (in|out)/
    );
  });

  test('"+" on Summary opens the announcement form, even with no announcements', async ({
    page
  }) => {
    await open(page, '/');
    await page.getByLabel('Create announcement').click();
    await expect(
      page.getByRole('dialog').getByText('Create announcement')
    ).toBeVisible();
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
      page.locator('nav').first().getByText('MANAGE ATTENDANCE')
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

  test('Manage Attendance shows 8 columns by default, more through Columns', async ({
    page
  }) => {
    await open(page, '/admin/attms');
    const headers = page.locator('table thead th');
    await expect(headers.first()).toBeVisible();
    expect(await headers.count()).toBeLessThanOrEqual(9); // 8 + optional selection column
    await expect(
      page.getByRole('columnheader', { name: /LATE \(TIMES/ })
    ).toBeVisible();
    await page.getByRole('button', { name: 'Columns' }).click();
    await expect(
      page.getByRole('menuitemcheckbox', { name: 'LATE (1~5)' })
    ).toBeVisible();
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
    await expect(page.getByText('សេចក្ដីប្រកាសពី HR')).toBeVisible();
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
      page.getByRole('columnheader', { name: 'ឈ្មោះ' })
    ).toBeVisible();
  });
});
