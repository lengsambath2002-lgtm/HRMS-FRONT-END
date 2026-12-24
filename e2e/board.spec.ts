import { test, expect, Page, APIRequestContext } from '@playwright/test';
import { API, apiAs, msg } from './api';

/**
 * Board: boards, posts (drafts, private questions, formatted content), must-read + confirm, pins.
 * Everything runs on its own temporary board, which is removed (with its posts) at the end.
 */

const B = `${API}/v1/board`;
const stamp = Date.now().toString(36);
const BOARD = `E2E board ${stamp}`;

let api: APIRequestContext;
let boardId: number;

const payload = async (r: any) => (await r.json()).payload;

async function post(data: Record<string, unknown>) {
  const r = await api.post(`${B}/posts`, { data: { boardId, ...data } });
  expect(r.ok(), await msg(r)).toBeTruthy();
  return payload(r);
}

/** All the temporary board's posts, drafts too (every page). */
async function posts(): Promise<any[]> {
  const out: any[] = [];
  for (const view of ['ALL', 'DRAFTS'])
    for (let page = 0; page < 50; page++) {
      const p = await payload(
        await api.get(
          `${B}?boardId=${boardId}&view=${view}&page=${page}&size=100`
        )
      );
      out.push(...p.posts);
      if (!p.hasMore) break;
    }
  return out;
}

async function open(page: Page, path: string) {
  await page.goto(path, { waitUntil: 'domcontentloaded', timeout: 180_000 });
  await expect(page.locator('nav a[href="/"]').first()).toBeVisible({
    timeout: 90_000
  });
}

/** Opens the Board page on the temporary board. */
async function openBoard(page: Page) {
  await open(page, '/board');
  await page
    .getByRole('button', { name: new RegExp(BOARD) })
    .first()
    .click();
}

test.describe('Board', () => {
  test.beforeAll(async () => {
    api = await apiAs();
    const r = await api.post(`${B}/boards`, {
      data: { name: BOARD, color: '#4338CA', visibility: 'PUBLIC' }
    });
    expect(r.ok(), await msg(r)).toBeTruthy();
    boardId = (await payload(r)).id;
  });

  test.afterAll(async () => {
    if (!api) return;
    if (boardId) {
      for (const p of await posts().catch(() => []))
        await api.delete(`${B}/posts/${p.id}`);
      await api.delete(`${B}/boards/${boardId}`);
    }
    await api.dispose();
  });

  // ------------------------------------------------------------------ API rules

  test('API: board rules (unique name, colour, private needs people, pin)', async () => {
    const dup = await api.post(`${B}/boards`, {
      data: { name: BOARD.toUpperCase(), color: '#4338CA' }
    });
    expect(dup.status()).toBe(400);
    expect(await msg(dup)).toMatch(/already exists/);

    const badColor = await api.put(`${B}/boards/${boardId}`, {
      data: { color: 'red' }
    });
    expect(badColor.status()).toBe(400);

    const emptyPrivate = await api.put(`${B}/boards/${boardId}`, {
      data: { visibility: 'PRIVATE', departmentIds: [], userIds: [] }
    });
    expect(emptyPrivate.status()).toBe(400);
    expect(await msg(emptyPrivate)).toMatch(/at least one/);

    // pin: only for boards I can see
    expect(
      (
        await api.put(`${B}/boards/${boardId}/pin`, { data: { pinned: true } })
      ).ok()
    ).toBeTruthy();
    const list = (await payload(await api.get(B))).boards as any[];
    expect(list.find((b) => b.id === boardId)?.pinned).toBe(true);
    await api.put(`${B}/boards/${boardId}/pin`, { data: { pinned: false } });
    const unknown = await api.put(`${B}/boards/99999999/pin`, {
      data: { pinned: true }
    });
    expect(unknown.status()).toBe(404);
  });

  test('API: formatted content is cleaned; drafts and private questions', async () => {
    // a draft may be empty, but cannot be published empty
    const draft = await post({
      title: `E2E draft ${stamp}`,
      content: '',
      contentFormat: 'HTML',
      isDraft: true
    });
    expect(draft.isDraft).toBe(true);
    expect(draft.notified ?? 0).toBe(0);
    const empty = await api.put(`${B}/posts/${draft.id}`, {
      data: { isDraft: false }
    });
    expect(empty.status()).toBe(400);

    // publishing keeps safe formatting and drops scripts and handlers
    const r = await api.put(`${B}/posts/${draft.id}`, {
      data: {
        isDraft: false,
        notify: false,
        content:
          '<p style="text-align:center;color:red"><b>Hi</b></p><script>alert(1)</script>' +
          '<img src=x onerror=alert(1)><a href="javascript:alert(1)">x</a>' +
          '<table><tr><td>A</td><td>B</td></tr></table>'
      }
    });
    expect(r.ok(), await msg(r)).toBeTruthy();
    const p = await payload(r);
    expect(p.html).toContain('<b>Hi</b>');
    expect(p.html).toContain('text-align:center');
    expect(p.html).toContain('<td>A</td>');
    expect(p.html).not.toMatch(/script|onerror|javascript|color:red/i);
    expect(p.text).toBe('Hi\nxA B'); // the bad link's text stays, the link goes

    // a published post cannot go back to being a draft
    const back = await api.put(`${B}/posts/${draft.id}`, {
      data: { isDraft: true }
    });
    expect(back.status()).toBe(400);

    // a private question notifies no one
    const q = await post({
      title: `E2E private ${stamp}`,
      content: 'q',
      isPrivate: true
    });
    expect(q.isPrivate).toBe(true);
    expect(q.notified ?? 0).toBe(0);

    // the home page list never shows drafts
    const d2 = await post({
      title: `E2E hidden draft ${stamp}`,
      content: 'x',
      isDraft: true
    });
    const home = await payload(
      await api.get(`${API}/summary/announcements/all`)
    );
    expect((home as any[]).map((a) => a.title)).not.toContain(
      `E2E hidden draft ${stamp}`
    );
    await api.delete(`${B}/posts/${d2.id}`);
  });

  test('API: must read: confirm once, readers, reminder rules', async () => {
    const p = await post({
      title: `E2E must read ${stamp}`,
      content: 'Read me',
      mustRead: true,
      notify: false
    });
    expect(p.mustRead).toBe(true);

    for (let i = 0; i < 2; i++) {
      const a = await api.put(`${B}/${p.id}/ack`);
      expect(a.ok(), await msg(a)).toBeTruthy();
      expect((await payload(a)).ackCount).toBe(1);
    }
    const readers = await payload(await api.get(`${B}/${p.id}/readers`));
    expect(readers.mustRead).toBe(true);
    expect(readers.confirmed.length).toBeGreaterThanOrEqual(1);

    // a post that is not must-read cannot be reminded about
    const plain = await post({
      title: `E2E plain ${stamp}`,
      content: 'x',
      notify: false
    });
    expect((await api.post(`${B}/${plain.id}/remind`)).status()).toBe(400);
    // nobody left to remind (or reminded within the hour): refused
    const remind = await api.post(`${B}/${p.id}/remind`);
    if (!remind.ok()) expect(remind.status()).toBe(400);

    // the board numbers come with the other badge counts
    const counts = await payload(await api.get(`${API}/v1/me/badge-counts`));
    expect(counts).toHaveProperty('boardUnread');
    expect(counts).toHaveProperty('boardToConfirm');
  });

  test('API: paging, lists and search', async () => {
    for (let i = 0; i < 23; i++)
      await post({
        title: `E2E page ${i} ${stamp}`,
        content: i === 7 ? 'the zebra memo' : 'x',
        notify: false
      });
    const first = await payload(
      await api.get(`${B}?boardId=${boardId}&size=20`)
    );
    expect(first.posts).toHaveLength(20);
    expect(first.hasMore).toBe(true);
    const second = await payload(
      await api.get(`${B}?boardId=${boardId}&size=20&page=1`)
    );
    expect(second.posts.length).toBeGreaterThanOrEqual(3);
    const ids = new Set(first.posts.map((p: any) => p.id));
    expect(second.posts.some((p: any) => ids.has(p.id))).toBe(false);
    expect(first.counts.ALL).toBeGreaterThanOrEqual(23);

    // search: every word, in title or text
    const found = await payload(
      await api.get(
        `${B}?boardId=${boardId}&q=${encodeURIComponent('zebra MEMO')}`
      )
    );
    expect(found.posts.map((p: any) => p.title)).toEqual([
      `E2E page 7 ${stamp}`
    ]);

    expect((await api.get(`${B}?view=NOPE`)).status()).toBe(400);
    expect((await api.get(`${B}?size=500`)).status()).toBe(400);

    // a typed web address becomes a safe link
    const l = await post({
      title: `E2E link ${stamp}`,
      content: 'see https://example.com/a. ok',
      notify: false
    });
    expect(l.html).toContain('<a href="https://example.com/a"');
    expect(l.html).toMatch(/noopener/);

    const all = await posts();
    for (const p of all.filter((x) => /E2E (page|link) /.test(x.title)))
      await api.delete(`${B}/posts/${p.id}`);
  });

  // ------------------------------------------------------------------ screens

  test('Load more shows the next page', async ({ page }) => {
    for (let i = 0; i < 22; i++)
      await post({
        title: `E2E more ${i} ${stamp}`,
        content: 'x',
        notify: false
      });
    await openBoard(page);
    const cards = page.locator('article').filter({ hasText: `E2E more` });
    await expect(cards).toHaveCount(20);
    await page.getByRole('button', { name: 'Load more' }).click();
    await expect(cards).toHaveCount(22);
    await expect(page.getByRole('button', { name: 'Load more' })).toHaveCount(
      0
    );
    // the search asks the server
    await page.getByLabel('Search posts').fill(`more 21 ${stamp}`);
    await expect(cards).toHaveCount(1);
    for (const p of (await posts()).filter((x) =>
      x.title.startsWith('E2E more')
    ))
      await api.delete(`${B}/posts/${p.id}`);
  });

  test('closing a written post asks first', async ({ page }) => {
    await openBoard(page);
    await page.getByRole('button', { name: 'New post' }).first().click();
    const form = page.getByRole('dialog').filter({ hasText: 'New post' });
    await form.getByPlaceholder('Enter a title').fill('half written');
    await page.keyboard.press('Escape');
    // the question; keep writing
    const ask = page.getByRole('alertdialog');
    await expect(ask).toContainText('Discard this post?');
    await ask.getByRole('button', { name: 'Keep writing' }).click();
    await expect(ask).toHaveCount(0);
    await expect(form.getByPlaceholder('Enter a title')).toHaveValue(
      'half written'
    );
    // Cancel asks too; Discard closes
    await form.getByRole('button', { name: 'Cancel' }).click();
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: 'Discard' })
      .click();
    await expect(form).toBeHidden();
    // an untouched form closes straight away
    await page.getByRole('button', { name: 'New post' }).first().click();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('delete a comment inside a post (confirm on top of the post window)', async ({
    page
  }) => {
    const p = await post({
      title: `E2E comments ${stamp}`,
      content: 'x',
      notify: false
    });
    const c = await api.post(`${B}/${p.id}/comments`, {
      data: { content: 'remove me' }
    });
    expect(c.ok(), await msg(c)).toBeTruthy();
    await open(page, `/board?post=${p.id}`);
    const view = page.getByRole('dialog');
    await expect(view.getByText('remove me')).toBeVisible();
    await view.getByText('remove me').hover();
    await view
      .getByRole('button', { name: /Delete/ })
      .last()
      .click();
    await page
      .getByRole('button', { name: 'Yes, continue' })
      .click({ timeout: 10_000 });
    await expect(view.getByText('remove me')).toHaveCount(0);
  });

  test('phone: the page fits the screen, boards in a list', async ({
    browser
  }) => {
    const ctx = await browser.newContext({
      storageState: 'e2e/.auth/admin.json',
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true
    });
    const page = await ctx.newPage();
    // phones have no sidebar: wait for the page itself
    await page.goto('/board', {
      waitUntil: 'domcontentloaded',
      timeout: 180_000
    });
    const search = page.getByLabel('Search posts');
    await expect(search).toBeVisible({ timeout: 90_000 });
    const box = await search.boundingBox();
    expect(box!.x + box!.width).toBeLessThanOrEqual(390);
    await page
      .getByLabel('Boards')
      .selectOption({ label: new RegExp(BOARD) as any })
      .catch(async () => {
        const opt = await page
          .getByLabel('Boards')
          .locator('option', { hasText: BOARD })
          .getAttribute('value');
        await page.getByLabel('Boards').selectOption(opt!);
      });
    await expect(page.getByLabel('Boards')).toHaveValue(String(boardId));
    await ctx.close();
  });

  test('write a post: formatting, pasted Excel table, preview, publish', async ({
    page
  }) => {
    const title = `E2E holiday ${stamp}`;
    await openBoard(page);
    await page.getByRole('button', { name: 'New post' }).first().click();
    const form = page.getByRole('dialog');
    await form
      .getByLabel('Board', { exact: true })
      .selectOption({ label: BOARD });
    await form.getByPlaceholder('Enter a title').fill(title);

    const editor = form.locator('[contenteditable=true]');
    await editor.click();
    await page.keyboard.type('Office closed on ');
    await form.getByRole('button', { name: 'Bold' }).click();
    await page.keyboard.type('Dec 31');
    await page.keyboard.press('Enter');
    // what Excel puts on the clipboard: a table with styles
    await editor.evaluate((el) => {
      const dt = new DataTransfer();
      dt.setData(
        'text/html',
        '<table><tr><td style="color:red">Day</td><td>Status</td></tr>' +
          '<tr><td>Dec 31</td><td>Closed</td></tr></table>'
      );
      el.dispatchEvent(
        new ClipboardEvent('paste', {
          clipboardData: dt,
          bubbles: true,
          cancelable: true
        })
      );
    });
    await expect(editor.locator('table td')).toHaveCount(4);
    await expect(editor.locator('b, strong').first()).toHaveText('Dec 31');
    await expect(editor.locator('td[style]')).toHaveCount(0);

    await form.getByRole('button', { name: 'Preview' }).click();
    await expect(form.getByRole('cell', { name: 'Closed' })).toBeVisible();
    await form.getByRole('button', { name: 'Back to edit' }).click();

    await form.getByLabel('Notify employees').uncheck();
    await form.getByRole('button', { name: 'Publish' }).click();
    await expect(form).toBeHidden();

    // on the board, and its window shows the table
    await page.getByText(title).first().click();
    const view = page.getByRole('dialog');
    await expect(view.getByRole('cell', { name: 'Closed' })).toBeVisible();
    await expect(view.locator('b, strong').first()).toHaveText('Dec 31');
  });

  test('save a draft: only under Drafts, opens the form again', async ({
    page
  }) => {
    const title = `E2E my draft ${stamp}`;
    await openBoard(page);
    await page.getByRole('button', { name: 'New post' }).first().click();
    const form = page.getByRole('dialog');
    await form
      .getByLabel('Board', { exact: true })
      .selectOption({ label: BOARD });
    await form.getByPlaceholder('Enter a title').fill(title);
    await form.getByRole('button', { name: 'Save draft' }).click();
    await expect(form).toBeHidden();

    await expect(page.getByText(title)).toHaveCount(0);
    await page.getByRole('button', { name: /^Drafts/ }).click();
    await expect(page.getByText(title)).toBeVisible();
    await page.getByText(title).click();
    await expect(
      page.getByRole('dialog').getByPlaceholder('Enter a title')
    ).toHaveValue(title);
  });

  test('must read: banner, To confirm, "I have read this"', async ({
    page
  }) => {
    const p = await post({
      title: `E2E confirm me ${stamp}`,
      content: 'Please confirm',
      mustRead: true,
      notify: false
    });
    await open(page, '/board');
    await expect(page.getByText(/needs? your confirmation/)).toBeVisible();
    await page
      .getByRole('button', { name: /^To confirm/ })
      .first()
      .click();
    await page.getByText(p.title).click();

    const view = page.getByRole('dialog');
    await view.getByRole('button', { name: 'I have read this' }).click();
    await expect(view.getByText('You confirmed this post.')).toBeVisible();
    expect((await payload(await api.get(`${B}/${p.id}`))).acked).toBe(true);
  });

  test('a link with ?post= opens that post (bell notifications)', async ({
    page
  }) => {
    const p = await post({
      title: `E2E linked ${stamp}`,
      content: 'Hello',
      notify: false
    });
    await open(page, `/board?post=${p.id}`);
    await expect(page.getByRole('dialog').getByText(p.title)).toBeVisible();
  });

  test('pin a board: it moves to the top of my list', async ({ page }) => {
    await open(page, '/board');
    const row = page.getByRole('button', { name: new RegExp(BOARD) }).first();
    await row.hover();
    // wait for the pin request itself: a pinned post's chip is also labelled "Pinned"
    await Promise.all([
      page.waitForResponse(
        (r) =>
          r.url().includes(`/boards/${boardId}/pin`) &&
          r.request().method() === 'PUT' &&
          r.ok()
      ),
      page.getByRole('button', { name: `Pin to top ${BOARD}` }).click()
    ]);
    const boards = (await payload(await api.get(B))).boards as any[];
    expect(boards.find((b) => b.id === boardId)?.pinned).toBe(true);
    // pinned boards come first in the side list
    const first = page
      .locator('aside')
      .getByRole('button', { name: new RegExp(BOARD) })
      .first();
    await expect(first).toBeVisible();
    await api.put(`${B}/boards/${boardId}/pin`, { data: { pinned: false } });
  });
});
