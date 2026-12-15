import { test, expect, Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

async function open(page: Page, path: string) {
  await page.goto(path, { waitUntil: 'domcontentloaded', timeout: 180_000 });
  await expect(page.locator('nav a[href="/"]').first()).toBeVisible({
    timeout: 90_000
  });
}

test.describe('Organization', () => {
  test('org chart: the company is shown once, cards count sub-units, chart is centred', async ({
    page
  }) => {
    await open(page, '/admin/organization?tab=chart');
    const chart = page.locator('.org-chart');
    await expect(chart.locator('li.oc-node').first()).toBeVisible();
    const top = await chart
      .locator('li.oc-node')
      .first()
      .locator('p')
      .first()
      .innerText();
    // no separate company box with the same name above the top unit
    await expect(chart.getByText(top, { exact: true })).toHaveCount(1);
    // the top card counts everyone below it (more than 0 when anyone is in a unit)
    const count = await chart
      .locator('li.oc-node')
      .first()
      .getByText(/\d+ ppl/)
      .first()
      .innerText();
    expect(Number(count.split(' ')[0])).toBeGreaterThan(0);
    // the top unit is in view (centred), not off to one side
    const box = await chart
      .locator('li.oc-node')
      .first()
      .locator('div')
      .first()
      .boundingBox();
    const vw = page.viewportSize()!.width;
    expect(box!.x).toBeGreaterThan(0);
    expect(box!.x + box!.width).toBeLessThan(vw);
  });

  test('table: document layout, search, Excel / Word / PDF', async ({
    page
  }) => {
    await open(page, '/admin/organization?tab=table');
    const doc = page.locator('article');
    await expect(
      doc.getByRole('heading', { name: 'Organization structure' })
    ).toBeVisible();
    await expect(doc).toContainText(/as of \d{1,2} \w+ \d{4}/);
    const table = doc.locator('table');
    await expect(table.locator('thead')).toContainText('No.');
    await expect(table.locator('thead')).toContainText('Staff');
    // a unit with units under it is merged down over them, with its own "Head office" row
    expect(await table.locator('td[rowspan]').count()).toBeGreaterThan(0);
    await expect(table.getByText('Head office').first()).toBeVisible();
    await expect(table.locator('tbody tr').last()).toContainText('Total');

    // search narrows it, and says so
    await page.getByLabel(/Search units/).fill('zzz-nothing');
    await expect(page.getByText('Nothing matches your search.')).toBeVisible();
    await page.getByLabel(/Search units/).fill('');

    // Excel: title, merged cells, same rows
    const [x] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Excel' }).click()
    ]);
    expect(x.suggestedFilename()).toMatch(
      /organization \d{4}-\d{2}-\d{2}\.xlsx$/
    );
    const ExcelJS: any = await import('exceljs');
    const wb = new (ExcelJS.Workbook || ExcelJS.default.Workbook)();
    await wb.xlsx.readFile((await x.path())!);
    const ws = wb.worksheets[0];
    expect(String(ws.getCell(1, 1).value)).toBe('Organization structure');
    expect(Object.keys(ws._merges || {}).length).toBeGreaterThan(2);

    // Word: a .doc with the same table
    const [w] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Word' }).click()
    ]);
    expect(w.suggestedFilename()).toMatch(/\.doc$/);
    const html = readFileSync((await w.path())!, 'utf8');
    expect(html).toContain('Organization structure');
    expect(html).toMatch(/rowspan="\d+"/);
    expect(html).toContain('landscape');

    // Print / PDF: the browser's print window opens with only the document
    await page.evaluate(() => {
      (window as any).__printed = '';
      const orig = HTMLIFrameElement.prototype;
      void orig;
      const obs = new MutationObserver(() => {
        const f = document.querySelector(
          'iframe[aria-hidden="true"]'
        ) as HTMLIFrameElement | null;
        if (f?.contentWindow && !(f as any).__hooked) {
          (f as any).__hooked = true;
          f.contentWindow.print = () => {
            (window as any).__printed = f.contentDocument!.body.innerText;
          };
        }
      });
      obs.observe(document.body, { childList: true });
    });
    await page.getByRole('button', { name: 'Print / PDF' }).click();
    await expect
      .poll(() => page.evaluate(() => (window as any).__printed as string))
      .toContain('Organization structure');

    // people: unit merged over its people
    await page.getByRole('tab', { name: /People/ }).click();
    await expect(
      doc.getByRole('heading', { name: 'Staff list by unit' })
    ).toBeVisible();
    await expect(table.locator('thead')).toContainText('Reports to');
  });

  test('Khmer: the table tab and export are translated', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('lang', 'km'));
    await open(page, '/admin/organization?tab=table');
    await expect(
      page.getByRole('heading', { name: 'រចនាសម្ព័ន្ធស្ថាប័ន' })
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'បោះពុម្ព / PDF' })
    ).toBeVisible();
  });
});

test('board editor: Escape in the link box closes only the link box', async ({
  page
}) => {
  await open(page, '/board');
  await page.getByRole('button', { name: 'New post' }).first().click();
  const form = page.getByRole('dialog').filter({ hasText: 'New post' });
  await form.getByPlaceholder('Enter a title').fill('typed');
  await form.getByRole('button', { name: 'Link' }).click();
  const box = form.getByLabel('Link address');
  await expect(box).toBeVisible();
  await box.press('Escape');
  await expect(box).toHaveCount(0);
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(form.getByPlaceholder('Enter a title')).toHaveValue('typed');
});
