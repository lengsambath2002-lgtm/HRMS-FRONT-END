/** Demo handlers: attendance lists and ledger, check-in (phone, QR, machine), schedules, exceptions and company rules. */
import { dispatch, fail, ok, route } from '../core';
import { nowIso, save } from '../db';
import {
  Person,
  departmentById,
  me,
  people,
  personById,
  personByLogin,
  reportsOf
} from '../people';
import {
  RULE_LIMITS,
  applyFilter,
  checkinSetup,
  decodeAttendanceId,
  exceptions,
  hourSetDto,
  hourSets,
  kinds,
  ledgerRow,
  penaltyOf,
  recordPunch,
  rowDto,
  rowsFor,
  rules,
  saveCheckin,
  saveScans,
  scans,
  scansOf,
  scheduleIdOf,
  scheduleMeta,
  today,
  toSec
} from '../attendance-data';

// ---------------------------------------------------------------- scope helpers

const isHr = (p: Person) => p.baseRole === 'HR_ADMIN';
/** People whose attendance the signed-in person may see. */
const visible = (p: Person): Person[] =>
  p.baseRole === 'HR_ADMIN' || p.baseRole === 'CEO'
    ? people()
    : p.baseRole === 'MANAGER_ADMIN'
    ? [p, ...reportsOf(p)]
    : [p];
const inDept = (p: Person, code?: string) => {
  if (!code) return true;
  const d = departmentById(p.departmentId);
  if (!d) return false;
  return (
    d.departmentCode === code ||
    departmentById(d.parentId)?.departmentCode === code
  );
};
const range = (q: Record<string, string>) => {
  const t = today();
  return [
    String(q.startDate || t).slice(0, 10),
    String(q.endDate || t).slice(0, 10)
  ];
};
const active = (list: Person[]) => list.filter((p) => p.activeStatus === 'Y');

// ---------------------------------------------------------------- my attendance

const myPresent: Parameters<typeof route>[2] = ({ userId, query }) => {
  const p = me(userId);
  const [s, e] = range(query);
  const rows = rowsFor(p, s, e);
  const shown = applyFilter(rows, query.filter);
  return ok(
    {
      attendance: shown.map(rowDto),
      lateCount: rows.filter((r) => r.lateIn === 1).length,
      missedCount: rows.filter(
        (r) => (r.missIn === 1 || r.missOut === 1) && !r.expDay
      ).length
    },
    'Get All Attendance successfully'
  );
};
route('GET', '/attendance/AttendenceByUser_present', myPresent);
route('GET', '/attendance/me/present', myPresent);
route('GET', '/attendance/AttendenceByUser', ({ userId, query }) => {
  const p = me(userId);
  const [s, e] = range(query);
  return ok(rowsFor(p, s, e).map(rowDto), 'Get All Attendance successfully');
});

route('GET', '/summary/attendance-penalty', ({ userId, query }) => {
  const p = me(userId);
  if (rules().attendance.penaltyMode === 0)
    return ok([], 'Get attendance penalty successfully');
  const [s, e] = range(query);
  const rows = rowsFor(p, s, e);
  const years = Array.from(new Set(rows.map((r) => r.date.slice(0, 4)))).sort();
  const out = years
    .map((y) => ({
      loginId: p.loginId,
      userId: p.id,
      internalId: p.employeeNo,
      departmentName: departmentById(p.departmentId)?.name ?? '',
      fullName: p.fullName,
      profilePhoto: p.profilePhoto,
      year: Number(y),
      penalty: penaltyOf(rows.filter((r) => r.date.startsWith(y)))
    }))
    .filter((x) => x.penalty > 0);
  return ok(out, 'Get attendance penalty successfully');
});

// web check-in / check-out (the older scan page)
const webPunch =
  (status: 'CHECK_IN' | 'CHECK_OUT') =>
  ({ userId }: any) => {
    const p = me(userId);
    const r = recordPunch(p, 'WEB', checkinSetup().locations[0]?.name ?? null, {
      forced: status
    });
    return ok(
      r,
      status === 'CHECK_IN' ? 'Check in successfully' : 'Check out successfully'
    );
  };
route('POST', '/attendance/check_in_scan_ip', webPunch('CHECK_IN'));
route('POST', '/attendance/check_out_scan_ip', webPunch('CHECK_OUT'));

// ---------------------------------------------------------------- team attendance (managers and HR)

route('GET', '/team/attendance/ledger', ({ userId, query }) => {
  const p = me(userId);
  const [s, e] = range(query);
  const list = active(visible(p))
    .filter((x) => inDept(x, query.dvsn_CD))
    .sort((a, b) => a.employeeNo.localeCompare(b.employeeNo))
    .map((x) => ledgerRow(x, s, e));
  return ok(list, 'Get Attendances by Organization successfully');
});

const userRows = (viewer: Person, q: Record<string, string>) => {
  const target = personByLogin(q.loginId);
  const [s, e] = range(q);
  const list = target
    ? [target]
    : active(visible(viewer)).filter((x) => inDept(x, q.dvsn_CD));
  const allowed = new Set(visible(viewer).map((x) => x.id));
  return list
    .filter((x) => allowed.has(x.id))
    .flatMap((x) => applyFilter(rowsFor(x, s, e), q.filter))
    .map(rowDto);
};
route('GET', '/team/attendance/daily', ({ userId, query }) =>
  ok(
    userRows(me(userId), query),
    'Get Attendances by Organization successfully'
  )
);
route('GET', '/team/attendance/details', ({ userId, query }) =>
  ok(
    userRows(me(userId), {
      ...query,
      dvsn_CD: query.dvsn_CD === 'undefined' ? '' : query.dvsn_CD
    }),
    'Get Attendances successfully'
  )
);

// admin/attendances/organization=<departmentId>
route('GET', '/admin/attendances/:org', ({ userId, params, query }) => {
  const m = /^organization=(\d+)$/.exec(params.org);
  if (!m) return fail(404, 'Not found');
  const viewer = me(userId);
  const [s, e] = range(query);
  const list = active(visible(viewer)).filter(
    (x) => x.departmentId === Number(m[1])
  );
  return ok(
    list.flatMap((x) => rowsFor(x, s, e)).map(rowDto),
    'Get Attendances by Organization successfully'
  );
});

route(
  'GET',
  '/admin/attendances/all-attendance/total/current-date',
  ({ userId }) => {
    const list = active(visible(me(userId)));
    const t = today();
    const rows = list.map((x) => rowsFor(x, t, t)[0]).filter(Boolean);
    return ok(
      {
        date: t,
        totalEmployees: list.length,
        checkedIn: rows.filter((r) => r.checkIn).length,
        checkedOut: rows.filter((r) => r.checkOut).length,
        late: rows.filter((r) => r.lateIn === 1).length,
        notCheckedIn: rows.filter((r) => !r.checkIn && !r.reason).length,
        onLeave: rows.filter((r) => !!r.reason).length
      },
      'OK'
    );
  }
);

// HR corrects a day: new check-in / check-out times
route('PUT', '/admin/attendances/:id', ({ userId, params, body }) => {
  const viewer = me(userId);
  if (viewer.baseRole === 'USER')
    return fail(403, 'Only HR or a manager can change attendance.');
  const { userId: uid, date } = decodeAttendanceId(Number(params.id));
  const p = personById(uid);
  if (!p || !/^\d{4}-\d{2}-\d{2}$/.test(date))
    return fail(404, 'Attendance not found');
  const norm = (t: any) =>
    t ? (String(t).length === 5 ? `${t}:00` : String(t).slice(0, 8)) : null;
  const tin = norm(body?.scanTimeIn),
    tout = norm(body?.scanTimeOut);
  if (tin && tout && toSec(tin) >= toSec(tout))
    return fail(400, 'Check-out must be after check-in.');
  const all = scans();
  const keep = all.filter((s) => !(s.userId === uid && s.date === date));
  const place = checkinSetup().locations[0]?.name ?? null;
  if (tin)
    keep.push({
      userId: uid,
      date,
      time: tin,
      status: 'CHECK_IN',
      source: 'WEB',
      place
    });
  if (tout)
    keep.push({
      userId: uid,
      date,
      time: tout,
      status: 'CHECK_OUT',
      source: 'WEB',
      place
    });
  if (!tin && !tout) keep.push(...scansOf(uid, date));
  all.splice(0, all.length, ...keep);
  saveScans();
  if (body?.hourSetId) {
    scheduleMeta().assigned[String(uid)] = Number(body.hourSetId);
    save('att_schedule_of');
  }
  return ok(null, 'Attendance updated successfully');
});

// person settings stored with attendance (allow checking / several devices)
route(
  'PUT',
  '/admin/user_management/update/available_checking/:loginId/:value',
  () => ok(null, 'Updated successfully')
);
route('PUT', '/admin/manage-user/multi_device/:loginId/:value', () =>
  ok(null, 'Updated successfully')
);

// ---------------------------------------------------------------- attendance exceptions

const exceptionDto = (e: ReturnType<typeof exceptions>[number]) => {
  const p = personById(e.userId);
  const d = departmentById(p?.departmentId);
  const days =
    Math.round(
      (new Date(e.endDate).getTime() - new Date(e.startDate).getTime()) /
        86400000
    ) + 1;
  return {
    id: e.id,
    userId: e.userId,
    name: p?.fullName ?? '',
    loginId: p?.loginId ?? '',
    photo: p?.profilePhoto ?? null,
    position: p?.position ?? null,
    unitName: d?.name ?? null,
    unitCode: d?.departmentCode ?? null,
    startDate: e.startDate,
    endDate: e.endDate,
    days,
    reason: e.reason
  };
};
const hrOnly = (userId: string | null) =>
  isHr(me(userId)) ? null : fail(403, 'Only HR can change this.');

route('GET', '/v1/attendance-exceptions', ({ userId }) => {
  const ids = new Set(visible(me(userId)).map((x) => x.id));
  return exceptions()
    .filter((e) => ids.has(e.userId))
    .sort((a, b) => b.startDate.localeCompare(a.startDate))
    .map(exceptionDto);
});
route('POST', '/v1/attendance-exceptions', ({ userId, body }) => {
  const denied = hrOnly(userId);
  if (denied) return denied;
  const s = String(body?.startDate || '').slice(0, 10),
    e = String(body?.endDate || s).slice(0, 10);
  if (!s || e < s) return fail(400, 'Choose a valid period.');
  const ids: number[] = (body?.userIds || []).map(Number).filter(Boolean);
  if (!ids.length) return fail(400, 'Choose at least one person.');
  const rows = exceptions();
  const made = ids.map((uid) => {
    const x = {
      id: rows.reduce((m, r) => Math.max(m, r.id), 0) + 1,
      userId: uid,
      startDate: s,
      endDate: e,
      reason: String(body?.reason || '')
    };
    rows.push(x);
    return x;
  });
  save('att_exceptions');
  return ok(made.map(exceptionDto), 'Saved.');
});
route('PUT', '/v1/attendance-exceptions/:id', ({ userId, params, body }) => {
  const denied = hrOnly(userId);
  if (denied) return denied;
  const x = exceptions().find((r) => r.id === Number(params.id));
  if (!x) return fail(404, 'Not found');
  if (body?.startDate) x.startDate = String(body.startDate).slice(0, 10);
  if (body?.endDate) x.endDate = String(body.endDate).slice(0, 10);
  if (body?.reason != null) x.reason = String(body.reason);
  if (x.endDate < x.startDate) return fail(400, 'Choose a valid period.');
  save('att_exceptions');
  return ok(exceptionDto(x), 'Saved.');
});
route('DELETE', '/v1/attendance-exceptions/:id', ({ userId, params }) => {
  const denied = hrOnly(userId);
  if (denied) return denied;
  const rows = exceptions();
  const i = rows.findIndex((r) => r.id === Number(params.id));
  if (i < 0) return fail(404, 'Not found');
  rows.splice(i, 1);
  save('att_exceptions');
  return ok(null, 'Deleted.');
});

// ---------------------------------------------------------------- check-in

const QR_WINDOW = 30;
const sign = (locId: number, w: number) =>
  ((locId * 2654435761 + w * 40503) >>> 0).toString(36);
const locView = (l: ReturnType<typeof checkinSetup>['locations'][number]) => ({
  id: l.id,
  name: l.name,
  address: l.address,
  lat: l.lat,
  lng: l.lng,
  radius: l.radius,
  active: l.active
});
const machineView = (
  m: ReturnType<typeof checkinSetup>['machines'][number]
) => ({ ...m });
const newKey = () =>
  'mk_' +
  Array.from({ length: 30 }, () =>
    Math.floor(Math.random() * 36).toString(36)
  ).join('');
const distance = (
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
) => {
  const R = 6371000,
    r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r,
    dLng = (b.lng - a.lng) * r;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
};

route('GET', '/v1/checkin/setup', () => {
  const s = checkinSetup();
  return {
    methods: s.methods,
    locations: s.locations.map(locView),
    machines: s.machines.map(machineView)
  };
});
route('PUT', '/v1/checkin/methods', ({ userId, body }) => {
  const denied = hrOnly(userId);
  if (denied) return denied;
  const allowed = ['MOBILE', 'QR', 'MACHINE'];
  const list = (Array.isArray(body?.methods) ? body.methods : [])
    .map(String)
    .filter((m: string) => allowed.includes(m));
  checkinSetup().methods = allowed.filter((m) => list.includes(m));
  saveCheckin();
  return ok({ methods: checkinSetup().methods }, 'Saved.');
});

const saveLoc = (id: number | null, body: any) => {
  const s = checkinSetup();
  const name = String(body?.name || '').trim();
  const lat = Number(body?.lat),
    lng = Number(body?.lng);
  if (!name) return fail(400, 'Enter a name for the location.');
  if (
    !isFinite(lat) ||
    !isFinite(lng) ||
    Math.abs(lat) > 90 ||
    Math.abs(lng) > 180
  )
    return fail(400, 'Choose a point on the map.');
  const radius = Math.max(10, Math.min(2000, Number(body?.radius) || 100));
  let l = id ? s.locations.find((x) => x.id === id) : undefined;
  if (id && !l) return fail(404, 'Location not found');
  if (!l) {
    l = {
      id: s.locations.reduce((m, x) => Math.max(m, x.id), 0) + 1,
      name,
      address: null,
      lat,
      lng,
      radius,
      active: true
    };
    s.locations.push(l);
  }
  Object.assign(l, {
    name,
    lat,
    lng,
    radius,
    address: body?.address ?? l.address,
    active: body?.active ?? l.active
  });
  saveCheckin();
  return ok(locView(l), id ? 'Location saved.' : 'Location added.');
};
route(
  'POST',
  '/v1/checkin/locations',
  ({ userId, body }) => hrOnly(userId) ?? saveLoc(null, body)
);
route(
  'PUT',
  '/v1/checkin/locations/:id',
  ({ userId, params, body }) =>
    hrOnly(userId) ?? saveLoc(Number(params.id), body)
);
route('DELETE', '/v1/checkin/locations/:id', ({ userId, params }) => {
  const denied = hrOnly(userId);
  if (denied) return denied;
  const s = checkinSetup();
  const i = s.locations.findIndex((x) => x.id === Number(params.id));
  if (i < 0) return fail(404, 'Location not found');
  s.locations.splice(i, 1);
  s.machines.forEach(
    (m) => m.locationId === Number(params.id) && (m.locationId = null)
  );
  saveCheckin();
  return ok(null, 'Location deleted.');
});
route('GET', '/v1/checkin/locations/:id/qr', ({ params }) => {
  const l = checkinSetup().locations.find((x) => x.id === Number(params.id));
  if (!l) return fail(404, 'Location not found');
  if (!l.active) return fail(400, `Check-in at ${l.name} is switched off.`);
  const nowS = Math.floor(Date.now() / 1000);
  const w = Math.floor(nowS / QR_WINDOW);
  return {
    token: `${l.id}.${w}.${sign(l.id, w)}`,
    location: l.name,
    expiresInSeconds: (w + 1) * QR_WINDOW - nowS
  };
});

const saveMachine = (id: number | null, body: any) => {
  const s = checkinSetup();
  const name = String(body?.name || '').trim();
  if (!name) return fail(400, 'Enter a name for the machine.');
  let m = id ? s.machines.find((x) => x.id === id) : undefined;
  if (id && !m) return fail(404, 'Machine not found');
  let key: string | undefined;
  if (!m) {
    key = newKey();
    m = {
      id: s.machines.reduce((x, y) => Math.max(x, y.id), 0) + 1,
      name,
      serialNo: null,
      locationId: null,
      keyPrefix: key.slice(0, 9),
      active: true,
      lastSeenAt: null,
      punchCount: 0
    };
    s.machines.push(m);
  }
  Object.assign(m, {
    name,
    serialNo: body?.serialNo ?? m.serialNo,
    locationId:
      body?.locationId === undefined
        ? m.locationId
        : body.locationId
        ? Number(body.locationId)
        : null,
    active: body?.active ?? m.active
  });
  saveCheckin();
  return ok(
    key ? { ...machineView(m), key } : machineView(m),
    id ? 'Machine saved.' : 'Machine added.'
  );
};
route(
  'POST',
  '/v1/checkin/machines',
  ({ userId, body }) => hrOnly(userId) ?? saveMachine(null, body)
);
route(
  'PUT',
  '/v1/checkin/machines/:id',
  ({ userId, params, body }) =>
    hrOnly(userId) ?? saveMachine(Number(params.id), body)
);
route('POST', '/v1/checkin/machines/:id/key', ({ userId, params }) => {
  const denied = hrOnly(userId);
  if (denied) return denied;
  const m = checkinSetup().machines.find((x) => x.id === Number(params.id));
  if (!m) return fail(404, 'Machine not found');
  const key = newKey();
  m.keyPrefix = key.slice(0, 9);
  saveCheckin();
  return ok({ ...machineView(m), key }, 'New key issued.');
});
route('DELETE', '/v1/checkin/machines/:id', ({ userId, params }) => {
  const denied = hrOnly(userId);
  if (denied) return denied;
  const s = checkinSetup();
  const i = s.machines.findIndex((x) => x.id === Number(params.id));
  if (i < 0) return fail(404, 'Machine not found');
  s.machines.splice(i, 1);
  saveCheckin();
  return ok(null, 'Machine deleted.');
});

route('GET', '/v1/checkin/me', ({ userId }) => {
  const p = me(userId);
  const s = checkinSetup();
  const list = scansOf(p.id, today());
  const last = list[list.length - 1];
  return {
    methods: s.methods,
    locations: s.locations
      .filter((l) => l.active)
      .map((l) => ({
        id: l.id,
        name: l.name,
        lat: l.lat,
        lng: l.lng,
        radius: l.radius
      })),
    today: list.map((x) => ({
      time: x.time,
      status: x.status,
      source: x.source,
      place: x.place
    })),
    next: last ? 'CHECK_OUT' : 'CHECK_IN',
    checkedOut: last?.status === 'CHECK_OUT'
  };
});

route('POST', '/v1/checkin/mobile', ({ userId, body }) => {
  const p = me(userId);
  const s = checkinSetup();
  if (!s.methods.includes('MOBILE'))
    return fail(
      400,
      'Checking in from your phone is switched off for your company.'
    );
  const locs = s.locations.filter((l) => l.active);
  if (!locs.length)
    return fail(400, 'Your company has not set up a check-in location yet.');
  const lat = Number(body?.lat),
    lng = Number(body?.lng);
  // Demo: any position is accepted; the punch is recorded at the nearest location.
  let place = locs[0];
  if (isFinite(lat) && isFinite(lng)) {
    place = locs.reduce(
      (best, l) =>
        distance(l, { lat, lng }) < distance(best, { lat, lng }) ? l : best,
      locs[0]
    );
  }
  const r = recordPunch(
    p,
    String(body?.device).toLowerCase() === 'computer' ? 'WEB' : 'MOBILE',
    place.name
  );
  return ok(r, 'Recorded.');
});

route('POST', '/v1/checkin/qr', ({ userId, body }) => {
  const p = me(userId);
  const s = checkinSetup();
  if (!s.methods.includes('QR'))
    return fail(
      400,
      'Checking in with a QR code is switched off for your company.'
    );
  const parts = String(body?.token || '')
    .trim()
    .split('.');
  if (parts.length !== 3)
    return fail(400, 'This QR code is not a check-in code.');
  const id = Number(parts[0]),
    w = Number(parts[1]);
  const l = s.locations.find((x) => x.id === id);
  if (!l) return fail(400, 'This QR code belongs to another company.');
  if (!l.active) return fail(400, `Check-in at ${l.name} is switched off.`);
  const now = Math.floor(Date.now() / 1000 / QR_WINDOW);
  if (w !== now && w !== now - 1)
    return fail(400, 'This QR code has expired. Scan the screen again.');
  if (sign(id, w) !== parts[2])
    return fail(400, 'This QR code is not a check-in code.');
  return ok(recordPunch(p, 'QR', l.name), 'Recorded.');
});

route(
  'POST',
  '/v1/checkin/machine/punch',
  ({ body }) => {
    const s = checkinSetup();
    if (!s.methods.includes('MACHINE'))
      return fail(400, 'Machine check-in is switched off for this company.');
    const emp = String(body?.employeeId || '');
    const p =
      personByLogin(emp) ||
      people().find((x) => x.employeeNo.toLowerCase() === emp.toLowerCase());
    if (!p) return fail(404, `No employee ${emp} in this company.`);
    const m = s.machines[0];
    if (m) {
      m.lastSeenAt = nowIso();
      m.punchCount += 1;
      saveCheckin();
    }
    const type = String(body?.type || 'AUTO').toUpperCase();
    const r = recordPunch(p, 'MACHINE', m?.name ?? null, {
      forced:
        type === 'IN' ? 'CHECK_IN' : type === 'OUT' ? 'CHECK_OUT' : undefined
    });
    return ok({ ...r, employee: p.fullName }, 'Recorded.');
  },
  { open: true }
);

// ---------------------------------------------------------------- schedules

const peopleOn = (id: number) =>
  active(people()).filter((p) => scheduleIdOf(p) === id).length;
const scheduleView = (h: ReturnType<typeof hourSets>[number]) => {
  const k = kinds().find((x) => x.id === h.workHourSetId);
  return {
    id: h.id,
    startWorkTime: h.startWorkTime,
    endWorkTime: h.endWorkTime,
    flexMinutes: h.flexMinutes,
    workType: k?.workType ?? null,
    workHourSetId: h.workHourSetId,
    kindName: k?.name ?? null,
    people: peopleOn(h.id),
    isDefault: scheduleMeta().defaultHourSetId === h.id
  };
};

route('GET', '/v1/schedules', () => ({
  schedules: hourSets().map(scheduleView),
  withoutSchedule: active(people()).filter((p) => scheduleIdOf(p) == null)
    .length,
  defaultHourSetId: scheduleMeta().defaultHourSetId
}));
route('GET', '/v1/schedules/people', () =>
  active(people()).map((p) => {
    const d = departmentById(p.departmentId);
    return {
      id: p.id,
      name: p.fullName,
      loginId: p.loginId,
      photo: p.profilePhoto,
      position: p.position,
      unitName: d?.name ?? null,
      unitCode: d?.departmentCode ?? null,
      scheduleId: scheduleIdOf(p)
    };
  })
);
route('PUT', '/v1/schedules/assign', ({ userId, body }) => {
  const denied = hrOnly(userId);
  if (denied) return denied;
  const sid = body?.scheduleId == null ? null : Number(body.scheduleId);
  if (sid != null && !hourSets().some((h) => h.id === sid))
    return fail(404, 'Schedule not found');
  const m = scheduleMeta();
  (body?.userIds || []).forEach((id: number) => (m.assigned[String(id)] = sid));
  save('att_schedule_of');
  return ok(null, 'Saved.');
});
route('PUT', '/v1/schedules/default/:id', ({ userId, params }) => {
  const denied = hrOnly(userId);
  if (denied) return denied;
  scheduleMeta().defaultHourSetId = Number(params.id);
  save('att_schedule_of');
  return ok(null, 'Saved.');
});

const kindView = (k: ReturnType<typeof kinds>[number]) => ({
  id: k.id,
  name: k.name,
  basis: k.workType,
  schedules: hourSets().filter((h) => h.workHourSetId === k.id).length
});
route('GET', '/v1/schedules/kinds', () => kinds().map(kindView));
const saveKind = (id: number | null, body: any) => {
  const name = String(body?.name || '').trim();
  const basis = ['FULL_TIME', 'PART_TIME', 'FLEXIBLE'].includes(body?.basis)
    ? body.basis
    : 'FULL_TIME';
  if (!name) return fail(400, 'Enter a name.');
  const rows = kinds();
  let k = id ? rows.find((x) => x.id === id) : undefined;
  if (id && !k) return fail(404, 'Not found');
  if (!k) {
    k = {
      id: rows.reduce((m, x) => Math.max(m, x.id), 0) + 1,
      workType: basis,
      name
    };
    rows.push(k);
  }
  k.name = name;
  k.workType = basis;
  save('att_kinds');
  return ok(kindView(k), 'Saved.');
};
route(
  'POST',
  '/v1/schedules/kinds',
  ({ userId, body }) => hrOnly(userId) ?? saveKind(null, body)
);
route(
  'PUT',
  '/v1/schedules/kinds/:id',
  ({ userId, params, body }) =>
    hrOnly(userId) ?? saveKind(Number(params.id), body)
);
route('DELETE', '/v1/schedules/kinds/:id', ({ userId, params }) => {
  const denied = hrOnly(userId);
  if (denied) return denied;
  const id = Number(params.id);
  if (hourSets().some((h) => h.workHourSetId === id))
    return fail(409, 'Schedules still use this kind. Change them first.');
  const rows = kinds();
  const i = rows.findIndex((x) => x.id === id);
  if (i < 0) return fail(404, 'Not found');
  rows.splice(i, 1);
  save('att_kinds');
  return ok(null, 'Deleted.');
});

// the older hour-set endpoints (same schedules)
route('GET', '/admin/WorkHour_set/AllWorkHOurs', () =>
  ok(
    kinds().map((k) => ({
      id: k.id,
      workType: k.workType,
      name: k.name,
      orgId: 'ORG_DEMO0001',
      hourSets: hourSets()
        .filter((h) => h.workHourSetId === k.id)
        .map((h) => ({
          id: h.id,
          startWorkTime: h.startWorkTime,
          endWorkTime: h.endWorkTime,
          flexMinutes: h.flexMinutes,
          orgId: 'ORG_DEMO0001'
        }))
    })),
    'Get all work hour sets successfully'
  )
);
route('GET', '/admin/hourset/getAllHourSet', () =>
  ok(hourSets().map(hourSetDto), 'Get all hour sets successfully')
);
const hhmmOf = (t: any) => (t ? String(t).slice(0, 5) : '');
const saveHourSet = (id: number | null, body: any) => {
  const st = hhmmOf(body?.startWorkTime),
    en = hhmmOf(body?.endWorkTime);
  if (!/^\d{2}:\d{2}$/.test(st) || !/^\d{2}:\d{2}$/.test(en))
    return fail(400, 'Enter start and end times.');
  if (toSec(st) >= toSec(en))
    return fail(400, 'The end time must be after the start time.');
  const rows = hourSets();
  let h = id ? rows.find((x) => x.id === id) : undefined;
  if (id && !h) return fail(404, 'Schedule not found');
  if (!h) {
    h = {
      id: rows.reduce((m, x) => Math.max(m, x.id), 0) + 1,
      startWorkTime: st,
      endWorkTime: en,
      flexMinutes: 0,
      workHourSetId: 1
    };
    rows.push(h);
  }
  h.startWorkTime = st;
  h.endWorkTime = en;
  if (body?.flexMinutes != null) h.flexMinutes = Number(body.flexMinutes) || 0;
  if (body?.workHourSetId) h.workHourSetId = Number(body.workHourSetId);
  save('att_hoursets');
  return ok(
    hourSetDto(h),
    id ? 'Hour set updated successfully' : 'Hour set created successfully'
  );
};
route(
  'POST',
  '/admin/hourset/createHours',
  ({ userId, body }) => hrOnly(userId) ?? saveHourSet(null, body)
);
route(
  'PUT',
  '/admin/hourset/updateHourSet/:id',
  ({ userId, params, body }) =>
    hrOnly(userId) ?? saveHourSet(Number(params.id), body)
);
route('DELETE', '/admin/hourset/delete-hourSet/:id', ({ userId, params }) => {
  const denied = hrOnly(userId);
  if (denied) return denied;
  const id = Number(params.id);
  if (peopleOn(id) > 0)
    return fail(
      400,
      `${peopleOn(id)} people still work this schedule. Move them first.`
    );
  if (scheduleMeta().defaultHourSetId === id)
    return fail(400, 'This is the default schedule.');
  const rows = hourSets();
  const i = rows.findIndex((x) => x.id === id);
  if (i < 0) return fail(404, 'Schedule not found');
  rows.splice(i, 1);
  save('att_hoursets');
  return ok(null, 'Hour set deleted successfully');
});

// ---------------------------------------------------------------- company rules

const rulesView = (p: Person) => {
  const r = rules();
  const can = isHr(p);
  return {
    leave: r.leave,
    overtime: r.overtime,
    attendance: r.attendance,
    limits: RULE_LIMITS,
    canManage: { leave: can, overtime: can, attendance: can }
  };
};
route('GET', '/v1/rules', async ({ userId, query, auth }) => {
  const p = me(userId);
  const view = rulesView(p);
  const include = String(query.include || '')
    .split(',')
    .map((x) => x.trim().toLowerCase());
  if (!include.includes('context')) return view;
  // ?include=context: the settings each rules section quotes (HR only in the demo; null otherwise)
  const get = async (url: string, params?: any) => {
    const r = await dispatch('GET', url, { params, auth });
    return r.status < 400 ? r.data?.payload ?? null : null;
  };
  const hr = isHr(p);
  const year = new Date().getFullYear();
  const [leaveTypes, balances, jobTypes, schedules, checkIn] = hr
    ? await Promise.all([
        get('/admin/leave-types'),
        get('/v1/leave-ops/balances', { year }),
        get('/v1/job-types'),
        get('/v1/schedules'),
        get('/v1/checkin/setup')
      ])
    : [null, null, null, null, null];
  return {
    ...view,
    context: {
      leaveTypes,
      leavePeriod: balances
        ? {
            year: balances.year ?? year,
            started: !!balances.started,
            validFrom: balances.validFrom ?? null,
            validUntil: balances.validUntil ?? null
          }
        : null,
      jobTypes,
      schedules,
      checkIn
    }
  };
});
route('PUT', '/v1/rules/:area', ({ userId, params, body }) => {
  const p = me(userId);
  if (!isHr(p)) return fail(403, 'Only HR can change the company rules.');
  const area = params.area as 'leave' | 'overtime' | 'attendance';
  const r = rules();
  if (!r[area]) return fail(404, 'Unknown rules.');
  for (const [k, v] of Object.entries(body || {})) {
    if (k === 'notes') {
      r[area].notes = String(v ?? '');
      continue;
    }
    const lim = RULE_LIMITS[`${area}.${k}`];
    if (!lim) continue;
    const n = Number(v);
    if (!isFinite(n) || n < lim.min || n > lim.max)
      return fail(400, `${k} must be between ${lim.min} and ${lim.max}.`);
    r[area][k] = n;
  }
  r[area].updatedAt = nowIso();
  r[area].updatedBy = p.fullName;
  save('rules');
  return ok(rulesView(p), 'Saved.');
});

// ---------------------------------------------------------------- salary import (file based: not in the demo)

const noFiles = () =>
  fail(400, 'Salary import and Excel files are not available in the demo.');
route('POST', '/admin/salary-import/upload', noFiles);
route('POST', '/admin/salary-import/export-overtime', noFiles);
route('GET', '/admin/salary-import/download-template', noFiles);
