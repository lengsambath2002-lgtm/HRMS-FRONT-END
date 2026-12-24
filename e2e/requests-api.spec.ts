import { test, expect, APIRequestContext } from '@playwright/test';
import { API, apiAs } from './api';

/**
 * One request API and one approval API (docId). Each answer must be the same as the old endpoint's
 * for that kind, since phase 1 only routes the call; nothing here creates or decides a request.
 */
let hr: APIRequestContext;
const range = 'startDate=2026-01-01&endDate=2026-12-31';
const body = async (r: any) => {
  expect(r.ok(), `HTTP ${r.status()} ${r.url()}`).toBeTruthy();
  return r.json();
};

test.describe('Requests and approvals API (docId)', () => {
  test.beforeAll(async () => {
    hr = await apiAs();
  });
  test.afterAll(async () => hr?.dispose());

  test('document types: leave, overtime and the active HR forms', async () => {
    const docs = (await body(await hr.get(`${API}/v1/docs`))).payload as any[];
    expect(docs.slice(0, 2).map((d) => d.docId)).toEqual(['leave', 'overtime']);
    const forms = (await body(await hr.get(`${API}/v1/request-forms`)))
      .payload as any[];
    expect(docs.slice(2).map((d) => d.docId)).toEqual(
      forms.map((f) => `form:${f.id}`)
    );
  });

  test('my requests: the same answer as the old lists', async () => {
    for (const [docId, old] of [
      ['leave', `/leave/my_leaves?${range}&page=0&size=5`],
      ['overtime', `/overtime/my_overtime_request?${range}&page=0&size=5`]
    ]) {
      const a = await body(
        await hr.get(
          `${API}/v1/requests/mine?docId=${docId}&${range}&page=0&size=5`
        )
      );
      const b = await body(await hr.get(API + old));
      expect(a.payload, docId).toEqual(b.payload);
      expect(a.pagination, docId).toEqual(b.pagination);
    }
    const a = await body(await hr.get(`${API}/v1/requests/mine?docId=forms`));
    const b = await body(await hr.get(`${API}/v1/form-requests/mine`));
    expect(a.payload).toEqual(b.payload);
  });

  test('approvals: the same answer as the old team lists', async () => {
    for (const [docId, old] of [
      ['leave', `/team/leave-requests?${range}&page=0&size=5`],
      ['overtime', `/team/overtime-requests?${range}&page=0&size=5`]
    ]) {
      const a = await body(
        await hr.get(
          `${API}/v1/approvals?docId=${docId}&${range}&page=0&size=5`
        )
      );
      const b = await body(await hr.get(API + old));
      expect(a.payload, docId).toEqual(b.payload);
    }
    const a = await body(
      await hr.get(`${API}/v1/approvals?docId=forms&status=ALL`)
    );
    const b = await body(
      await hr.get(`${API}/v1/form-requests/review?status=ALL`)
    );
    expect(a.payload).toEqual(b.payload);
  });

  test('one request: the same as the old detail', async () => {
    const list = (
      await body(
        await hr.get(`${API}/team/leave-requests?${range}&page=0&size=20`)
      )
    ).payload;
    const id = list.data?.[0]?.id;
    test.skip(!id, 'no leave this year');
    const a = await body(await hr.get(`${API}/v1/requests/${id}?docId=leave`));
    const b = await body(await hr.get(`${API}/leave/getLeaveBy/${id}`));
    expect(a.payload).toEqual(b.payload);
  });

  test('bad input is refused plainly', async () => {
    for (const url of [
      '/v1/requests/mine?docId=nope',
      '/v1/requests/mine?docId=leave', // no dates
      '/v1/approvals?docId=form:abc'
    ])
      expect((await hr.get(API + url)).status(), url).toBe(400);
    const r = await hr.post(`${API}/v1/approvals/decide`, {
      data: { docId: 'leave', ids: [1], decision: 'MAYBE' }
    });
    expect(r.status()).toBe(400);
    const none = await hr.post(`${API}/v1/approvals/decide`, {
      data: { docId: 'overtime', ids: [], decision: 'APPROVED' }
    });
    expect(none.status()).toBe(400);
  });
});
