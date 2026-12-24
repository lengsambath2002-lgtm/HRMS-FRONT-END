import { test, expect } from '@playwright/test';

/**
 * Settings → Leave / Overtime / Attendance → Policy: the rules form and its preview document.
 * The separate /policies page is gone, so these tabs are the only place the policies live.
 */
const AREAS = [
  { tab: 'leave', title: 'Leave policy' },
  { tab: 'overtime', title: 'Overtime policy' },
  { tab: 'attendance', title: 'Attendance policy' }
];

test.describe('Policy tabs', () => {
  for (const { tab, title } of AREAS) {
    test(`${tab}: form and preview load`, async ({ page }, info) => {
      const crashes: string[] = [];
      page.on('pageerror', (e) => crashes.push(e.message));

      await page.goto(`/admin/snp?tab=${tab}&sub=policy`, {
        waitUntil: 'domcontentloaded',
        timeout: 180_000
      });
      const main = page.getByRole('main');

      // the preview document: its title and the "Preview" label above it
      await expect(main.getByText(title).first()).toBeVisible({
        timeout: 90_000
      });
      await expect(main.getByText(/^Preview/)).toBeVisible();
      // the rules form beside it
      await expect(main.getByRole('textbox').first()).toBeVisible();
      // nothing links to the removed /policies page
      await expect(main.locator('a[href^="/policies"]')).toHaveCount(0);

      await info.attach(`${tab}-policy`, {
        body: await page.screenshot({ fullPage: true }),
        contentType: 'image/png'
      });
      expect(crashes, 'errors on the page').toEqual([]);
    });
  }

  test('the old /policies address is gone', async ({ page }) => {
    const r = await page.goto('/policies', { timeout: 180_000 });
    expect(r?.status()).toBe(404);
  });
});
