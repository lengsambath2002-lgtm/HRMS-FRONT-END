import { test, expect, APIRequestContext } from '@playwright/test';
import { API, apiAs, msg } from './api';

let api: APIRequestContext;
test.beforeAll(async () => {
  api = await apiAs();
});
test.afterAll(async () => api?.dispose());

test.describe('API', () => {
  test('the company department list loads (nested units come back as plain JSON)', async () => {
    const r = await api.get(`${API}/admin/department/organization/mine`);
    expect(r.status()).toBe(200);
    const units = (await r.json()).payload;
    expect(units.length).toBeGreaterThan(0);
    expect(units.some((u: any) => u.parentId)).toBeTruthy();
    expect(JSON.stringify(units)).not.toContain('hibernateLazyInitializer');
  });

  test('check-in with an imprecise location is refused and nothing is saved', async () => {
    const setup = (await (await api.get(`${API}/v1/checkin/me`)).json())
      .payload;
    test.skip(
      !setup.locations?.length,
      'this company has no check-in location (HR sets one in Settings)'
    );
    const before = setup.today.length;
    const hq = setup.locations[0];
    const r = await api.post(`${API}/v1/checkin/mobile`, {
      data: { lat: hq.lat, lng: hq.lng, accuracy: 151, device: 'computer' }
    });
    expect(r.ok()).toBeFalsy();
    expect(await msg(r)).toContain('only accurate to about 151 m');
    const after = (await (await api.get(`${API}/v1/checkin/me`)).json()).payload
      .today.length;
    expect(after).toBe(before);
  });

  test('a personal calendar meeting (no invitees) can be saved and deleted', async () => {
    const r = await api.post(`${API}/v1/calendar/events`, {
      data: {
        type: 'MEETING',
        title: 'E2E personal',
        allDay: false,
        start: '2026-12-11T09:00',
        end: '2026-12-11T10:00',
        everyone: false,
        attendeeIds: [],
        unitIds: []
      }
    });
    expect(await msg(r)).toBe('Saved.');
    const id = (await r.json()).payload.id;
    const d = await api.delete(`${API}/v1/calendar/events/${id}`);
    expect(d.ok()).toBeTruthy();
  });

  test('calendar events do not appear in the organization change log', async () => {
    const r = await api.get(`${API}/v1/org/reporting/overview`);
    const changes = ((await r.json()).payload?.recentChanges || []) as any[];
    expect(
      changes.filter((c) => c.entityType === 'CALENDAR_EVENT')
    ).toHaveLength(0);
  });

  test('an admin cannot deactivate themselves; their row is flagged as self', async () => {
    const list = (await (await api.get(`${API}/admin/employees`)).json())
      .payload as any[];
    const me = list.find((e) => e.self);
    expect(me).toBeTruthy();
    const r = await api.post(`${API}/admin/employees/${me.id}/deactivate`);
    expect(r.ok()).toBeFalsy();
    expect(await msg(r)).toMatch(/cannot deactivate yourself|last HR admin/i);
  });

  test('"remove user" has the same safety checks as deactivate (cannot remove yourself)', async () => {
    const list = (await (await api.get(`${API}/admin/employees`)).json())
      .payload as any[];
    const me = list.find((e) => e.self);
    const r = await api.put(
      `${API}/admin/user_management/users/${encodeURIComponent(
        me.userId
      )}/remove`
    );
    expect(r.ok()).toBeFalsy();
    expect(await msg(r)).toMatch(/cannot deactivate yourself|last HR admin/i);
    // the old unchecked URLs are gone
    const old = await api.put(
      `${API}/new/manager/admin/user_management/remove-user/${encodeURIComponent(
        me.userId
      )}`
    );
    expect(old.ok()).toBeFalsy();
  });

  test('team approval lists answer on the new URLs', async () => {
    const q = 'startDate=2026-01-01&endDate=2026-12-31&page=0&size=5';
    for (const path of ['team/leave-requests', 'team/overtime-requests']) {
      const r = await api.get(`${API}/${path}?${q}`);
      expect(r.ok(), path).toBeTruthy();
    }
    const ledger = await api.get(
      `${API}/team/attendance/ledger?startDate=2026-12-01&endDate=2026-12-13`
    );
    expect(ledger.ok()).toBeTruthy();
  });

  test('a top admin with no manager still gets an approver (fallback)', async () => {
    for (const type of ['LEAVE', 'OVERTIME']) {
      const r = await api.get(
        `${API}/summary/getManagerApprover?requestType=${type}`
      );
      const managers = (await r.json()).payload?.managers || [];
      expect(managers.length, `${type} approvers`).toBeGreaterThan(0);
    }
  });

  test('company rules are validated', async () => {
    const rules = (await (await api.get(`${API}/v1/rules`)).json()).payload;
    expect(rules.leave.sickMinDays).toBeDefined();
    const bad = await api.put(`${API}/v1/rules/leave`, {
      data: { ...rules.leave, sickMinDays: 99 }
    });
    expect(bad.ok()).toBeFalsy();
    const urgentBelow = await api.put(`${API}/v1/rules/overtime`, {
      data: {
        ...rules.overtime,
        weekdayNormalMaxHours: 2,
        weekdayExceptionalMaxHours: 1
      }
    });
    expect(urgentBelow.ok()).toBeFalsy();
  });

  test('a policy cannot be published without content', async () => {
    const r = await api.post(`${API}/v1/policies`, {
      data: {
        title: 'E2E empty',
        category: 'General',
        content: '',
        status: 'PUBLISHED'
      }
    });
    expect(r.ok()).toBeFalsy();
  });

  test('weekend overtime limit above the 10 h legal cap is refused', async () => {
    const types = (await (await api.get(`${API}/v1/job-types`)).json())
      .payload as any[];
    test.skip(!types?.length, 'no job types');
    const t = types[0];
    const r = await api.put(`${API}/v1/job-types/${t.id}`, {
      data: { ...t, weekendMaxHours: 12 }
    });
    expect(r.ok()).toBeFalsy();
  });

  test('reminder rules exist and "run reminders now" works (at most once a day per person)', async () => {
    const rules = (await (await api.get(`${API}/v1/rules`)).json()).payload;
    expect(rules.attendance.remindCheckInMinutes).toBeDefined();
    expect(rules.attendance.remindCheckOutMinutes).toBeDefined();
    const first = await api.post(`${API}/v1/rules/attendance/reminders/run`);
    expect(first.ok()).toBeTruthy();
    const again = await api.post(`${API}/v1/rules/attendance/reminders/run`);
    expect(
      (await again.json()).payload.sent,
      'a second run sends nothing new'
    ).toBe(0);
  });
});
