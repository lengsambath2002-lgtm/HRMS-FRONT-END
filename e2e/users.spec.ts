import { test, expect, request, APIRequestContext } from '@playwright/test';
import { API, apiAs } from './api';

/**
 * Users: who may call the user and admin APIs, and what signed-out callers can learn.
 *
 * Uses one test employee in the HR's own company, `e2e.employee`, whose email is on the reserved .invalid domain:
 * made once and reused, given a fresh temporary login for the run, and turned off again at the end.
 * The temporary password stays in memory; it is never printed.
 */
// login ids are unique across companies: when another company already has this one, the run uses
// one tied to the signed-in HR account instead (see beforeAll)
let EMP = 'e2e.employee';
const payload = async (r: any) => (await r.json()).payload;

let hr: APIRequestContext;
let anon: APIRequestContext;
let emp: APIRequestContext;
let empId: number;
let hrUser: { id: number; userId: string };

test.describe.configure({ mode: 'serial' });

test.describe('Users API', () => {
  test.beforeAll(async () => {
    hr = await apiAs();
    anon = await request.newContext();
    const me = await payload(await hr.get(`${API}/v1/me/profile`));
    const all = (await payload(
      await hr.get(`${API}/admin/employees`)
    )) as any[];
    const mine =
      all.find((e) => e.userId === (me.userId || me.loginId)) ||
      all.find((e) => e.self);
    hrUser = { id: mine.id, userId: mine.userId };

    const ownId = `${EMP}.${String(
      me?.profile?.loginId ?? hrUser.userId ?? 'hr'
    ).replace(/[^a-z0-9]/gi, '')}`.toLowerCase();
    let e =
      all.find((x) => x.userId === EMP) || all.find((x) => x.userId === ownId);
    if (e) EMP = e.userId;
    if (!e) {
      const depts = (await payload(
        await hr.get(`${API}/admin/department/organization/findAllDepartment`)
      )) as any[];
      const make = (userId: string) =>
        hr.post(`${API}/admin/employees`, {
          // a reserved address that can never receive mail
          data: {
            userId,
            fullName: 'E2E Employee',
            email: `${userId}@example.invalid`,
            departmentId: depts[0].id
          }
        });
      let r = await make(EMP);
      if (r.status() === 409) {
        // taken by another company
        EMP = ownId;
        r = await make(EMP);
      }
      expect(r.ok(), await r.text()).toBeTruthy();
      e = await payload(r);
    } else if (e.activeStatus !== 'Y') {
      expect(
        (await hr.post(`${API}/admin/employees/${e.id}/activate`)).ok()
      ).toBeTruthy();
    }
    empId = e.id;
    const login = await hr.post(`${API}/admin/employees/${empId}/login`);
    // only the status in messages: the reply holds the temporary password
    expect(login.ok(), `new login: HTTP ${login.status()}`).toBeTruthy();
    const temp = (await payload(login)).temporaryPassword as string;
    const first = await anon.post(`${API}/v1/auth/credentials`, {
      data: { userId: EMP, password: temp }
    });
    expect(first.ok(), `first sign-in: HTTP ${first.status()}`).toBeTruthy();
    // a temporary password gives no session, only a short window to set a new password
    expect((await payload(first)).mustChangePassword).toBe(true);
    const password = `E2e!${Math.random().toString(36).slice(2, 10)}Aa1`;
    const set = await anon.post(`${API}/v1/auth/reset-password`, {
      data: { userId: EMP, newPassword: password }
    });
    expect(set.ok(), `set password: HTTP ${set.status()}`).toBeTruthy();
    const signIn = await anon.post(`${API}/v1/auth/credentials`, {
      data: { userId: EMP, password }
    });
    expect(signIn.ok(), `sign-in: HTTP ${signIn.status()}`).toBeTruthy();
    const token = (await payload(signIn)).token;
    emp = await request.newContext({
      extraHTTPHeaders: { Authorization: `Bearer ${token}` }
    });
  });

  test.afterAll(async () => {
    if (empId) await hr.post(`${API}/admin/employees/${empId}/deactivate`);
    await Promise.all([hr?.dispose(), anon?.dispose(), emp?.dispose()]);
  });

  test('an employee is signed in', async () => {
    expect((await emp.get(`${API}/v1/me/profile`)).status()).toBe(200);
    // the organization pages stay open to everyone
    expect((await emp.get(`${API}/admin/org/chart`)).status()).toBe(200);
  });

  test('an employee cannot make themselves HR admin', async () => {
    const r = await emp.put(
      `${API}/admin/user_management/update/user/${EMP}/role/HR_ADMIN`
    );
    expect(r.status()).toBe(403);
    const list = (await payload(
      await hr.get(`${API}/admin/employees?q=${EMP}`)
    )) as any[];
    expect(list.find((x) => x.userId === EMP)?.baseRole).not.toBe('HR_ADMIN');
  });

  test('an employee cannot change approvers', async () => {
    const body = { data: [{ managerLoginId: EMP, level: 1 }] };
    expect(
      (
        await emp.put(`${API}/admin/manage-user/${EMP}/assign-managers`, body)
      ).status()
    ).toBe(403);
    expect(
      (
        await emp.post(`${API}/admin/manage-user/${EMP}/assign-managers`, body)
      ).status()
    ).toBe(403);
  });

  test("an employee cannot read colleagues' data", async () => {
    const routes = [
      '/admin/user_management/users',
      '/admin/user_management/get/all/user/role/USER',
      '/admin/user_management/get/roles',
      '/admin/user_management/contracts',
      `/admin/leave_balance/get/leave_balance/${hrUser.id}`,
      `/admin/manage-user/${hrUser.userId}/managers`,
      '/admin/overtime_balance/users?month=1&year=2026',
      '/team/attendance/daily',
      '/team/attendance/ledger',
      '/admin/salary-import/download-template'
    ];
    for (const r of routes) {
      expect((await emp.get(API + r)).status(), r).toBe(403);
    }
  });

  test("an employee cannot open a colleague's leave or overtime, or push to the company", async () => {
    const range =
      'startDate=2020-01-01&endDate=2030-12-31&page=0&size=1&sort=id';
    const leave = (
      await payload(await hr.get(`${API}/leave/my_leaves?${range}`))
    )?.data?.[0];
    const ot = (
      await payload(
        await hr.get(`${API}/overtime/my_overtime_request?${range}`)
      )
    )?.data?.[0];
    if (leave) {
      // HR sees their own; the employee is neither the requester nor an approver
      expect(
        (await hr.get(`${API}/leave/getLeaveBy/${leave.id}`)).status()
      ).toBe(200);
      expect(
        (await emp.get(`${API}/leave/getLeaveBy/${leave.id}`)).status()
      ).toBe(404);
    }
    if (ot) {
      expect(
        (await hr.get(`${API}/overtime/overtime_request_id/${ot.id}`)).status()
      ).toBe(200);
      expect(
        (await emp.get(`${API}/overtime/overtime_request_id/${ot.id}`)).status()
      ).toBe(404);
    }
    // pushes are sent by the server itself; there is no endpoint to send one
    const push = await emp.post(`${API}/notification/web-push/send`, {
      data: { title: 'x', body: 'y' }
    });
    expect([404, 405]).toContain(push.status());
  });

  test('holiday sync without permission is a plain 403', async () => {
    const r = await emp.post(`${API}/public_holidays/sync?year=2026`);
    expect(r.status()).toBe(403);
    expect(await r.text()).not.toMatch(/api_key|calendarific/i);
  });

  test('a new password always goes to the signed-in account, whatever the body names', async () => {
    // the body names the HR account; the server ignores it and uses the employee's own session, which has
    // no verified code right now, so the change is refused and HR's password is never touched
    const r = await emp.put(`${API}/v1/auth/new-password`, {
      data: {
        userId: hrUser.userId,
        useInttId: 'ORG_KOSIGN',
        newPassword: 'Xx!' + Math.random().toString(36).slice(2, 10) + '9a'
      }
    });
    expect(r.status()).toBe(403);
    expect(await r.text()).toMatch(/Verify the code/i);
  });

  test('HR can still use them', async () => {
    for (const r of [
      '/admin/user_management/users',
      '/admin/user_management/get/all/user/role/USER',
      '/admin/user_management/contracts',
      `/admin/leave_balance/get/leave_balance/${empId}`,
      '/admin/salary-import/download-template'
    ]) {
      expect((await hr.get(API + r)).status(), r).toBe(200);
    }
  });

  test('departments: only your own company, without its settings', async () => {
    const depts = (await payload(
      await hr.get(`${API}/admin/department/organization/mine`)
    )) as any[];
    expect(depts.length).toBeGreaterThan(1);
    // another company's departments: asking by its id finds nothing
    const other =
      depts[0].organization.id === 'ORG_KOSIGN'
        ? 'ORG_ROYALGROUP'
        : 'ORG_KOSIGN';
    expect(
      (await hr.get(`${API}/admin/department/organization/${other}`)).status()
    ).toBe(404);
    expect(Object.keys(depts[0].organization).sort()).toEqual([
      'code',
      'id',
      'name'
    ]);
  });

  test('forgot password gives the same answer for an unknown ID', async () => {
    const ask = async (userId: string) => {
      const r = await anon.post(`${API}/v1/auth/forgot-password`, {
        data: { userId }
      });
      const b = await r.json();
      return {
        status: r.status(),
        message: b.message,
        keys: Object.keys(b.payload || {}).sort()
      };
    };
    // the real one's code goes to a reserved address that never receives mail
    const real = await ask(EMP);
    const unknown = await ask('no.such.user.e2e');
    expect(unknown).toEqual(real);
    expect(unknown.status).toBe(200);
    // a code for an unknown ID is just a wrong code
    const c = await anon.post(`${API}/v1/auth/otp-confirm`, {
      data: { userId: 'no.such.user.e2e', code: '123456' }
    });
    expect(await c.json()).toMatchObject({
      message: 'The verification code is incorrect.'
    });
    // account details need sign-in
    expect((await anon.get(`${API}/v1/auth/users/${EMP}`)).status()).toBe(401);
  });

  test('errors have one plain shape', async () => {
    const r = await hr.get(`${API}/admin/leave_balance/get/leave_balance/abc`);
    expect(r.status()).toBe(400);
    const b = await r.json();
    expect(b).toMatchObject({
      status: false,
      statusCode: 400,
      message: 'The userId is not valid.'
    });
    expect(b.detail).toBeUndefined();
    const m = await hr.get(`${API}/v1/auth/register/check-id`);
    expect(await m.json()).toMatchObject({ message: 'The id is required.' });
  });

  test('an employee cannot use the approval API for leave or overtime', async () => {
    const range = 'startDate=2026-01-01&endDate=2026-12-31';
    for (const docId of ['leave', 'overtime']) {
      expect(
        (await emp.get(`${API}/v1/approvals?docId=${docId}&${range}`)).status(),
        docId
      ).toBe(403);
      expect(
        (
          await emp.post(`${API}/v1/approvals/decide`, {
            data: { docId, ids: [1], decision: 'APPROVED' }
          })
        ).status(),
        docId
      ).toBe(403);
    }
    // their own requests are fine
    expect(
      (await emp.get(`${API}/v1/requests/mine?docId=leave&${range}`)).status()
    ).toBe(200);
  });

  test('the new route names work and the removed old ones are gone', async () => {
    const q = 'startDate=2026-12-01&endDate=2026-12-14';
    expect((await hr.get(`${API}/attendance/me/present?${q}`)).status()).toBe(
      200
    );
    for (const old of [
      `/attendance/AttendenceByUser_present?${q}`,
      '/admin/user_management/getAllContract',
      '/v1/policies',
      '/admin/announcements/all',
      '/v1/board/me/counts',
      '/v1/company/hr-contact'
    ])
      expect((await hr.get(API + old)).status(), old).toBe(404);
  });
});

test.describe('Users UI', () => {
  test.describe('signed out', () => {
    test.use({ storageState: { cookies: [], origins: [] } });

    test('Sign in with empty fields says what is missing', async ({ page }) => {
      await page.goto('/signin');
      const button = page.getByRole('button', { name: /^sign in$/i });
      await expect(button).toBeEnabled();
      await button.click();
      await expect(page.getByText('Enter your ID or email.')).toBeVisible();
      await expect(page.getByText('Enter your password.')).toBeVisible();
      await page.getByLabel(/ID or email/).fill('someone');
      await expect(page.getByText('Enter your ID or email.')).toBeHidden();
    });

    test('Forgot password does not say whether the ID exists', async ({
      page
    }) => {
      await page.goto('/signin');
      await page.getByLabel(/ID or email/).fill('no.such.user.e2e');
      await page.getByRole('button', { name: 'Forgot password?' }).click();
      await page
        .getByRole('dialog')
        .getByRole('button')
        .filter({ hasText: /continue|send/i })
        .first()
        .click();
      await expect(
        page.getByText(/If this account exists, we sent a code/)
      ).toBeVisible();
      await expect(
        page.getByText('This user is not registered yet.')
      ).toHaveCount(0);
    });
  });

  test('phone: every button has a name and the employee tabs all show', async ({
    page
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/admin/employees');
    const tabs = page.getByRole('tab');
    await expect(tabs.first()).toBeVisible();
    for (const tab of await tabs.all()) {
      const box = (await tab.boundingBox())!;
      expect(box.x + box.width, await tab.innerText()).toBeLessThanOrEqual(390);
    }
    const nameless = await page.evaluate(() =>
      [...document.querySelectorAll('button,a[href]')]
        .filter((e) => (e as HTMLElement).getBoundingClientRect().width > 0)
        .filter(
          (e) =>
            !(
              e.getAttribute('aria-label') ||
              e.getAttribute('title') ||
              (e as HTMLElement).innerText.trim()
            )
        )
        .map((e) => e.outerHTML.slice(0, 120))
    );
    expect(nameless).toEqual([]);
  });

  test('Khmer: the theme button and the approval page are translated', async ({
    page,
    browser
  }) => {
    await page.addInitScript(() => localStorage.setItem('lang', 'km'));
    await page.goto('/profile');
    await expect(
      page.getByRole('button', { name: 'ប្ដូរផ្ទៃភ្លឺ ឬងងឹត' })
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'ម៉ឺនុយគណនី' })
    ).toBeVisible();
    const ctx = await browser.newContext({
      storageState: { cookies: [], origins: [] }
    });
    const out = await ctx.newPage();
    await out.addInitScript(() => localStorage.setItem('lang', 'km'));
    await out.goto('/approval');
    await expect(out.getByText(/សារឥតបានការ/)).toBeVisible();
    await ctx.close();
  });
});
