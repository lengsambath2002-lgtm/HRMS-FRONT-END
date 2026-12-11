import { test, expect } from '@playwright/test';

test.describe('Khmer dialogs', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('lang', 'km'));
  });

  test('attendance detail dialog opens in Khmer', async ({ page }) => {
    await page.goto('/admin/attms', {
      waitUntil: 'domcontentloaded',
      timeout: 180_000
    });
    const row = page.locator('table tbody tr').first();
    await expect(row).toBeVisible({ timeout: 90_000 });
    test.skip(
      (await row.innerText()).includes('មិនមានទិន្នន័យ'),
      'no attendance rows'
    );
    // any employee's row (names differ between companies)
    await row.locator('td').nth(1).click();
    // a detail dialog or the detail page, whichever this list opens
    await page.waitForTimeout(6000);
    await page.screenshot({ path: 'e2e-results/khmer-attendance-detail.png' });
    const dialogs = page.getByRole('dialog');
    const text = (await dialogs.count())
      ? await dialogs.last().innerText()
      : await page.locator('main').last().innerText();
    for (const w of [
      'Attendance Details',
      'Attendance Management',
      'Cancel',
      'Check-in Time',
      'No results available',
      'Search...',
      'DAY OF WEEK',
      'CHECK IN',
      'THURSDAY',
      'records',
      'Missed in / out'
    ])
      expect(text).not.toContain(w);
  });

  test('month name on the overtime card is in Khmer', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded', timeout: 180_000 });
    await expect(
      page
        .getByText(
          /ធ្នូ|មករា|កុម្ភៈ|មីនា|មេសា|ឧសភា|មិថុនា|កក្កដា|សីហា|កញ្ញា|តុលា|វិច្ឆិកា/
        )
        .first()
    ).toBeVisible({ timeout: 90_000 });
  });
});
