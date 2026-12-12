/** Demo handlers: organization structure (units, chart, people, jobs, assignments, reporting, workflows), departments. */
import { fail, ok, route } from '../core';
import { dayOffset, nextId, nowIso, save, ymd } from '../db';
import {
  COMPANY,
  DATA_SCOPE,
  Department,
  ORG_ID,
  Person,
  departmentById,
  departmentDto,
  departments,
  me,
  orgDto,
  people,
  personById,
  reportsOf,
  saveDepartments,
  savePeople
} from '../people';
import {
  UNIT_TYPE_LABELS,
  UNIT_TYPE_ORDER,
  applyCompany,
  assignmentView,
  companySettings,
  assignments,
  careerGrades,
  changeLog,
  delegations,
  jobLevels,
  logChange,
  orderedUnits,
  orgPerson,
  orgTreeView,
  positionView,
  positions,
  subtreeIds,
  unitHeadFor,
  unitPath,
  unitView,
  workflows
} from '../org-data';

const activePeople = () => people().filter((p) => p.activeStatus !== 'N');
const num = (v: any) =>
  v === null || v === undefined || v === '' || v === 'null' ? null : Number(v);

// ------------------------------------------------------------------ company location (organization/*)

route('GET', '/organization/all', () => {
  applyCompany();
  return [orgDto()];
});
route('GET', '/organization/:id', ({ params }) => {
  applyCompany();
  return params.id === ORG_ID || params.id === COMPANY.code
    ? orgDto()
    : fail(404, 'Organization not found.');
});
route('PUT', '/organization/:id', ({ body }) => {
  const s = companySettings();
  ['lat', 'lng', 'range', 'checkInMethods', 'name'].forEach((k) => {
    if (body?.[k] !== undefined) s[k] = body[k];
  });
  save('companySettings');
  applyCompany();
  return ok(orgDto(), 'Organization updated.');
});

// ------------------------------------------------------------------ departments (legacy endpoints)

const deptList = () => orderedUnits().map(departmentDto);

route('GET', '/admin/department/organization/mine', () => deptList());
route('GET', '/admin/department/organization/findAllDepartment', () =>
  ok(deptList(), 'Get all departments successfully')
);
route('GET', '/admin/department/organization/:orgId', () => deptList());
route('GET', '/admin/department', () => deptList());
route(
  'GET',
  '/v1/auth/departments/:code',
  ({ params }) =>
    String(params.code).toLowerCase() === COMPANY.code.toLowerCase()
      ? orderedUnits().map((d) => ({ code: d.departmentCode, name: d.name }))
      : [],
  { open: true }
);

function createDept(
  body: any,
  actor: Person
): Department | ReturnType<typeof fail> {
  const name = String(body?.name || '').trim();
  if (!name) return fail(400, 'Name is required.');
  const rows = departments();
  let code = String(body?.departmentCode || body?.code || '')
    .trim()
    .toUpperCase();
  if (!code)
    code =
      name
        .replace(/[^a-z0-9]+/gi, '-')
        .replace(/^-|-$/g, '')
        .toUpperCase()
        .slice(0, 20) || 'UNIT';
  if (rows.some((d) => d.departmentCode.toLowerCase() === code.toLowerCase())) {
    if (body?.departmentCode || body?.code)
      return fail(409, `The code ${code} is already used.`);
    code = `${code}-${nextId(rows)}`;
  }
  let parentId = num(body?.parentId);
  if (!parentId && body?.parentDepartmentCode)
    parentId =
      rows.find((d) => d.departmentCode === body.parentDepartmentCode)?.id ??
      null;
  const d: Department = {
    id: nextId(rows),
    name,
    departmentCode: code,
    parentId,
    headUserId: num(body?.headUserId),
    unitType: (body?.unitType || body?.type || 'DEPARTMENT') as any,
    description: body?.description ?? null,
    sortOrder: nextId(rows)
  };
  rows.push(d);
  saveDepartments();
  logChange(
    'UNIT',
    d.id,
    'CREATE',
    `Created ${d.name}${
      parentId ? ` under ${departmentById(parentId)?.name}` : ''
    }`,
    actor
  );
  return d;
}

function deleteDept(id: number, actor: Person) {
  const rows = departments();
  const d = departmentById(id);
  if (!d) return fail(404, 'Unit not found.');
  if (rows.some((x) => x.parentId === id))
    return fail(400, 'Move or delete its sub-units first.');
  if (people().some((p) => p.departmentId === id && p.activeStatus !== 'N'))
    return fail(400, 'Move the people in this unit to another unit first.');
  if (positions().some((p) => p.unitId === id))
    return fail(400, 'Delete or move the positions of this unit first.');
  rows.splice(rows.indexOf(d), 1);
  saveDepartments();
  logChange('UNIT', id, 'DELETE', `Deleted ${d.name}`, actor);
  return null;
}

route('POST', '/admin/department', ({ body, userId }) => {
  const d = createDept(body, me(userId));
  return 'status' in d ? d : ok(departmentDto(d), 'Department created.');
});
route('PUT', '/admin/department/:id', ({ params, body }) => {
  const d = departmentById(params.id);
  if (!d) return fail(404, 'Department not found.');
  if (body?.name) d.name = String(body.name).trim();
  if (body?.departmentCode)
    d.departmentCode = String(body.departmentCode).trim();
  if (body?.parentDepartmentCode !== undefined)
    d.parentId =
      departments().find((x) => x.departmentCode === body.parentDepartmentCode)
        ?.id ?? null;
  saveDepartments();
  return ok(departmentDto(d), 'Department updated.');
});
route('DELETE', '/admin/department/:id', ({ params, userId }) => {
  const err = deleteDept(Number(params.id), me(userId));
  return err || ok(null, 'Department deleted.');
});

// ------------------------------------------------------------------ org: overview

route('GET', '/admin/org/summary', () => {
  const units = departments();
  const all = activePeople();
  const byType: Record<string, number> = {};
  units.forEach((u) => (byType[u.unitType] = (byType[u.unitType] || 0) + 1));
  const pos = positions()
    .filter((p) => p.active)
    .map(positionView);
  return {
    employees: all.length,
    unassigned: all.filter((p) => !departmentById(p.departmentId)).length,
    withoutManager: all.filter((p) => !p.managerId).length,
    units: units.length,
    unitsWithoutHead: units.filter((u) => !u.headUserId).length,
    unitsByType: byType,
    positions: pos.length,
    plannedHeadcount: pos.reduce((n, p) => n + p.headcount, 0),
    vacancies: pos.reduce((n, p) => n + p.vacancies, 0),
    recentChanges: changeLog().slice(0, 15)
  };
});

route('GET', '/admin/org/unit-types', () =>
  UNIT_TYPE_ORDER.map((key, rank) => ({
    key,
    label: UNIT_TYPE_LABELS[key],
    rank
  }))
);

route('GET', '/admin/org/my-scope', ({ userId }) => {
  const p = me(userId);
  const scope = DATA_SCOPE[p.baseRole];
  const everyone = scope === 'COMPANY';
  const unitIds = everyone
    ? null
    : scope === 'SELF'
    ? []
    : departments()
        .filter((d) => d.headUserId === p.id || d.id === p.departmentId)
        .flatMap((d) => subtreeIds(d.id));
  return {
    scope,
    everyone,
    unitIds: unitIds ? Array.from(new Set(unitIds)) : null,
    userCount: everyone ? null : reportsOf(p).length + 1
  };
});

// ------------------------------------------------------------------ units

route('GET', '/admin/org/units', () => orgTreeView());

route('POST', '/admin/org/units', ({ body, userId }) => {
  const parent = departmentById(num(body?.parentId));
  if (body?.parentId && !parent) return fail(400, 'Parent unit not found.');
  const type = body?.unitType || body?.type || 'DEPARTMENT';
  if (
    parent &&
    UNIT_TYPE_ORDER.indexOf(type) < UNIT_TYPE_ORDER.indexOf(parent.unitType)
  )
    return fail(
      400,
      `A ${UNIT_TYPE_LABELS[type]} cannot sit under a ${
        UNIT_TYPE_LABELS[parent.unitType]
      }.`
    );
  const d = createDept(
    { ...body, departmentCode: body?.code, unitType: type },
    me(userId)
  );
  return 'status' in d ? d : ok(unitView(d), 'Unit created.');
});

route('PUT', '/admin/org/units/:id/move', ({ params, body, userId }) => {
  const d = departmentById(params.id);
  if (!d) return fail(404, 'Unit not found.');
  const parentId = num(body?.parentId);
  if (parentId && subtreeIds(d.id).includes(parentId))
    return fail(400, 'A unit cannot move under itself.');
  const parent = departmentById(parentId);
  if (
    parent &&
    UNIT_TYPE_ORDER.indexOf(d.unitType) <
      UNIT_TYPE_ORDER.indexOf(parent.unitType)
  )
    return fail(
      400,
      `A ${UNIT_TYPE_LABELS[d.unitType]} cannot sit under a ${
        UNIT_TYPE_LABELS[parent.unitType]
      }.`
    );
  d.parentId = parentId;
  // order among the new siblings
  const siblings = orderedUnits().filter(
    (x) => x.parentId === parentId && x.id !== d.id
  );
  const index =
    body?.index == null
      ? siblings.length
      : Math.max(0, Math.min(Number(body.index), siblings.length));
  siblings.splice(index, 0, d);
  siblings.forEach((s, i) => (s.sortOrder = i + 1));
  saveDepartments();
  logChange(
    'UNIT',
    d.id,
    'MOVE',
    `Moved ${d.name}${parent ? ` under ${parent.name}` : ' to the top level'}`,
    me(userId)
  );
  return ok(unitView(d), 'Unit moved.');
});

function setHead(d: Department, headId: number | null, actor: Person) {
  const old = d.headUserId;
  d.headUserId = headId;
  // people of the unit who reported to the old head (or nobody) now report to the new head
  if (headId)
    people()
      .filter(
        (p) =>
          p.departmentId === d.id &&
          p.id !== headId &&
          (p.managerId === old || !p.managerId)
      )
      .forEach((p) => (p.managerId = headId));
  savePeople();
  saveDepartments();
  logChange(
    'UNIT',
    d.id,
    'HEAD',
    `${personById(headId ?? -1)?.fullName ?? 'Nobody'} heads ${d.name}`,
    actor
  );
}

route('PUT', '/admin/org/units/:id/head', ({ params, body, userId }) => {
  const d = departmentById(params.id);
  if (!d) return fail(404, 'Unit not found.');
  const head = num(body?.userId);
  if (head && !personById(head)) return fail(400, 'Person not found.');
  setHead(d, head, me(userId));
  return ok(unitView(d), 'Head updated.');
});

route('PUT', '/admin/org/units/:id', ({ params, body, userId }) => {
  const d = departmentById(params.id);
  if (!d) return fail(404, 'Unit not found.');
  if (body?.name !== undefined) {
    const name = String(body.name).trim();
    if (!name) return fail(400, 'Name is required.');
    d.name = name;
  }
  if (body?.code) {
    const code = String(body.code).trim();
    if (
      departments().some(
        (x) =>
          x.id !== d.id && x.departmentCode.toLowerCase() === code.toLowerCase()
      )
    )
      return fail(409, `The code ${code} is already used.`);
    d.departmentCode = code;
  }
  if (body?.unitType) d.unitType = body.unitType;
  if (body?.description !== undefined) d.description = body.description || null;
  if (body?.active !== undefined) (d as any).active = !!body.active;
  if (body && 'headUserId' in body && num(body.headUserId) !== d.headUserId)
    setHead(d, num(body.headUserId), me(userId));
  saveDepartments();
  logChange('UNIT', d.id, 'UPDATE', `Updated ${d.name}`, me(userId));
  return ok(unitView(d), 'Unit updated.');
});

route('DELETE', '/admin/org/units/:id', ({ params, userId }) => {
  const err = deleteDept(Number(params.id), me(userId));
  return err || ok(null, 'Unit deleted.');
});

route('GET', '/admin/org/units/:id/members', ({ params, query }) => {
  const ids =
    query.includeSubUnits === 'true'
      ? subtreeIds(Number(params.id))
      : [Number(params.id)];
  return activePeople()
    .filter((p) => ids.includes(p.departmentId))
    .map(orgPerson);
});

route('POST', '/admin/org/units/:id/members', ({ params, body, userId }) => {
  const d = departmentById(params.id);
  if (!d) return fail(404, 'Unit not found.');
  const ids: number[] = (body?.userIds || []).map(Number);
  const day = body?.effectiveDate
    ? String(body.effectiveDate).slice(0, 10)
    : ymd(new Date());
  const rows = assignments();
  ids.forEach((id) => {
    const p = personById(id);
    if (!p || p.departmentId === d.id) return;
    p.departmentId = d.id;
    p.managerId =
      d.headUserId && d.headUserId !== p.id
        ? d.headUserId
        : unitHeadFor(p, d.id)?.id ?? p.managerId;
    rows
      .filter((a) => a.userId === id && a.primary && !a.endDate)
      .forEach((a) => (a.endDate = dayOffset(-1)));
    rows.push({
      id: nextId(rows),
      userId: id,
      primary: true,
      changeType: 'TRANSFER',
      startDate: day,
      endDate: null,
      unitId: d.id,
      positionId: null,
      positionTitle: p.position,
      jobLevelId: null,
      careerGradeId: null,
      reportingManagerId: p.managerId,
      employmentType: 'FULL_TIME',
      reason: body?.reason || null,
      createdBy: userId,
      createdAt: nowIso()
    });
    logChange(
      'ASSIGNMENT',
      id,
      'TRANSFER',
      `${p.fullName} moved to ${d.name}`,
      me(userId)
    );
  });
  savePeople();
  save('org.assignments');
  return ok(
    activePeople()
      .filter((p) => p.departmentId === d.id)
      .map(orgPerson),
    `Moved ${ids.length} employee(s).`
  );
});

route('GET', '/admin/org/unassigned', () =>
  activePeople()
    .filter((p) => !departmentById(p.departmentId))
    .map(orgPerson)
);

route('GET', '/admin/org/people', ({ query }) => {
  const q = (query.q || '').trim().toLowerCase();
  return activePeople()
    .filter(
      (p) =>
        !q ||
        [p.fullName, p.loginId, p.position, p.email].some((v) =>
          (v || '').toLowerCase().includes(q)
        )
    )
    .map(orgPerson);
});

route('GET', '/admin/org/chart', ({ query }) => {
  const withMembers = query.withMembers === 'true';
  const units = orderedUnits();
  const node = (d: Department): any => ({
    ...unitView(d),
    ...(withMembers
      ? {
          members: activePeople()
            .filter((p) => p.departmentId === d.id)
            .map(orgPerson)
        }
      : {}),
    children: units.filter((u) => u.parentId === d.id).map(node)
  });
  return {
    company: { id: COMPANY.id, name: COMPANY.name, code: COMPANY.code },
    units: units
      .filter((u) => !u.parentId || !departmentById(u.parentId))
      .map(node)
  };
});

// ------------------------------------------------------------------ job levels & career grades

route('GET', '/admin/org/job-levels', () =>
  [...jobLevels()]
    .sort((a, b) => a.rank - b.rank)
    .map((l) => ({ ...l, orgId: ORG_ID }))
);
route('PUT', '/admin/org/job-levels/order', ({ body }) => {
  const ids: number[] = (Array.isArray(body) ? body : body?.ids || []).map(
    Number
  );
  jobLevels().forEach((l) => {
    const i = ids.indexOf(l.id);
    if (i >= 0) l.rank = i + 1;
  });
  save('org.jobLevels');
  return ok(
    [...jobLevels()].sort((a, b) => a.rank - b.rank),
    'Order saved.'
  );
});

function catalogCrud(kind: 'job-levels' | 'career-grades') {
  const rows = () =>
    (kind === 'job-levels' ? jobLevels() : careerGrades()) as any[];
  const name = kind === 'job-levels' ? 'org.jobLevels' : 'org.careerGrades';
  const label = kind === 'job-levels' ? 'Job level' : 'Career grade';
  const field = kind === 'job-levels' ? 'jobLevelId' : 'careerGradeId';
  const apply = (row: any, body: any) => {
    ['code', 'name', 'track', 'rank', 'managerial', 'active'].forEach((k) => {
      if (body?.[k] !== undefined)
        row[k] = k === 'rank' ? Number(body[k]) : body[k];
    });
  };
  route('GET', `/admin/org/${kind}`, () =>
    [...rows()]
      .sort((a, b) => a.rank - b.rank)
      .map((r) => ({ ...r, orgId: ORG_ID }))
  );
  route('POST', `/admin/org/${kind}`, ({ body }) => {
    if (!String(body?.name || '').trim()) return fail(400, 'Name is required.');
    const list = rows();
    if (
      body?.code &&
      list.some((r) => r.code.toLowerCase() === String(body.code).toLowerCase())
    )
      return fail(409, `The code ${body.code} is already used.`);
    const row: any = {
      id: nextId(list),
      code: '',
      name: '',
      rank: list.length + 1,
      active: true
    };
    if (kind === 'job-levels') row.managerial = false;
    else row.track = 'INDIVIDUAL';
    apply(row, body);
    if (!row.code) row.code = `${kind === 'job-levels' ? 'L' : 'G'}${row.id}`;
    list.push(row);
    save(name);
    return ok(row, `${label} saved.`);
  });
  route('PUT', `/admin/org/${kind}/:id`, ({ params, body }) => {
    const row = rows().find((r) => r.id === Number(params.id));
    if (!row) return fail(404, `${label} not found.`);
    apply(row, body);
    save(name);
    return ok(row, `${label} saved.`);
  });
  route('DELETE', `/admin/org/${kind}/:id`, ({ params }) => {
    const list = rows();
    const i = list.findIndex((r) => r.id === Number(params.id));
    if (i < 0) return fail(404, `${label} not found.`);
    if (positions().some((p: any) => p[field] === list[i].id))
      return fail(
        400,
        `Positions use this ${label.toLowerCase()}. Change them first.`
      );
    list.splice(i, 1);
    save(name);
    return ok(null, `${label} deleted.`);
  });
}
catalogCrud('job-levels');
catalogCrud('career-grades');

// ------------------------------------------------------------------ positions

route('GET', '/admin/org/positions', ({ query }) => {
  const unitId = num(query.unitId);
  return positions()
    .filter((p) => !unitId || p.unitId === unitId)
    .map(positionView);
});

const applyPosition = (row: any, body: any) => {
  if (body?.title !== undefined) row.title = String(body.title).trim();
  if (body?.code) row.code = String(body.code).trim();
  ['unitId', 'jobLevelId', 'careerGradeId', 'reportsToPositionId'].forEach(
    (k) => {
      if (body && k in body) row[k] = num(body[k]);
    }
  );
  if (body?.headcount !== undefined)
    row.headcount = Math.max(0, Number(body.headcount) || 0);
  if (body?.description !== undefined)
    row.description = body.description || null;
  if (body?.active !== undefined) row.active = !!body.active;
};

route('POST', '/admin/org/positions', ({ body }) => {
  if (!String(body?.title || '').trim()) return fail(400, 'Title is required.');
  const rows = positions();
  const row: any = {
    id: nextId(rows),
    code: '',
    title: '',
    unitId: null,
    jobLevelId: null,
    careerGradeId: null,
    reportsToPositionId: null,
    headcount: 1,
    description: null,
    active: true
  };
  applyPosition(row, body);
  if (!row.code) row.code = `POS-${String(row.id).padStart(3, '0')}`;
  rows.push(row);
  save('org.positions');
  return ok(positionView(row), 'Position saved.');
});
route('PUT', '/admin/org/positions/:id', ({ params, body }) => {
  const row = positions().find((p) => p.id === Number(params.id));
  if (!row) return fail(404, 'Position not found.');
  applyPosition(row, body);
  save('org.positions');
  return ok(positionView(row), 'Position saved.');
});
route('DELETE', '/admin/org/positions/:id', ({ params }) => {
  const rows = positions();
  const i = rows.findIndex((p) => p.id === Number(params.id));
  if (i < 0) return fail(404, 'Position not found.');
  rows.forEach(
    (p) =>
      p.reportsToPositionId === rows[i].id && (p.reportsToPositionId = null)
  );
  rows.splice(i, 1);
  save('org.positions');
  return ok(null, 'Position deleted.');
});

// ------------------------------------------------------------------ assignments

function history(userId: number) {
  const p = personById(userId);
  const rows = assignments()
    .filter((a) => a.userId === userId)
    .sort((a, b) => b.startDate.localeCompare(a.startDate) || b.id - a.id)
    .map(assignmentView);
  return {
    user: { id: userId, name: p?.fullName ?? '', loginId: p?.loginId ?? '' },
    current: rows.filter((a) => !a.endDate || a.endDate >= ymd(new Date())),
    history: rows
  };
}

route('GET', '/admin/org/employees/:userId/assignments', ({ params }) =>
  personById(params.userId)
    ? history(Number(params.userId))
    : fail(404, 'Employee not found.')
);

route(
  'POST',
  '/admin/org/employees/:userId/assignments',
  ({ params, body, userId }) => {
    const p = personById(params.userId);
    if (!p) return fail(404, 'Employee not found.');
    const unitId = num(body?.unitId) ?? p.departmentId;
    if (unitId && !departmentById(unitId)) return fail(400, 'Unit not found.');
    const primary = body?.primary !== false;
    const start = body?.startDate
      ? String(body.startDate).slice(0, 10)
      : ymd(new Date());
    const pos = positions().find((x) => x.id === num(body?.positionId));
    const rows = assignments();
    let manager =
      body && 'reportingManagerId' in body
        ? num(body.reportingManagerId)
        : undefined;
    if (primary) {
      if (manager === undefined)
        manager =
          unitId !== p.departmentId
            ? unitHeadFor(p, unitId)?.id ?? p.managerId
            : p.managerId;
      rows
        .filter((a) => a.userId === p.id && a.primary && !a.endDate)
        .forEach((a) => {
          const d = new Date(start + 'T00:00:00');
          d.setDate(d.getDate() - 1);
          a.endDate = ymd(d);
        });
      p.departmentId = unitId as number;
      p.managerId = manager ?? null;
      if (pos) p.position = pos.title;
      savePeople();
    }
    const a = {
      id: nextId(rows),
      userId: p.id,
      primary,
      changeType: body?.changeType || (primary ? 'UPDATE' : 'ADDITIONAL'),
      startDate: start,
      endDate: body?.endDate || null,
      unitId: unitId || null,
      positionId: pos?.id ?? null,
      positionTitle: pos?.title ?? p.position,
      jobLevelId: num(body?.jobLevelId),
      careerGradeId: num(body?.careerGradeId),
      reportingManagerId: manager ?? null,
      employmentType: body?.employmentType || 'FULL_TIME',
      reason: body?.reason || null,
      createdBy: userId,
      createdAt: nowIso()
    };
    rows.push(a);
    save('org.assignments');
    logChange(
      'ASSIGNMENT',
      p.id,
      a.changeType,
      `${p.fullName}: ${a.changeType.toLowerCase()} to ${
        departmentById(unitId)?.name ?? 'no unit'
      }`,
      me(userId)
    );
    return ok(history(p.id), 'Assignment saved.');
  }
);

route('PUT', '/admin/org/assignments/:id/end', ({ params, body }) => {
  const a = assignments().find((x) => x.id === Number(params.id));
  if (!a) return fail(404, 'Assignment not found.');
  a.endDate = body?.endDate
    ? String(body.endDate).slice(0, 10)
    : ymd(new Date());
  save('org.assignments');
  return ok(history(a.userId), 'Assignment ended.');
});

route('GET', '/admin/org/assignments/recent', ({ query }) =>
  [...assignments()]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id)
    .slice(0, Number(query.limit) || 20)
    .map(assignmentView)
);

// ------------------------------------------------------------------ reporting lines

route('GET', '/admin/org/reporting', () => {
  const all = activePeople();
  const ids = new Set(all.map((p) => p.id));
  const node = (p: Person, seen: Set<number>): any => ({
    ...orgPerson(p),
    reports: all
      .filter((r) => r.managerId === p.id && !seen.has(r.id))
      .map((r) => node(r, new Set([...seen, r.id])))
  });
  return all
    .filter((p) => !p.managerId || !ids.has(p.managerId))
    .map((p) => node(p, new Set([p.id])));
});

route('GET', '/admin/org/reporting/:userId', ({ params }) => {
  const p = personById(params.userId);
  if (!p) return fail(404, 'Employee not found.');
  const managers: any[] = [];
  const seen = new Set([p.id]);
  let m = personById(p.managerId ?? -1);
  while (m && !seen.has(m.id)) {
    seen.add(m.id);
    managers.push(orgPerson(m));
    m = personById(m.managerId ?? -1);
  }
  const direct = activePeople().filter((r) => r.managerId === p.id);
  let indirect = 0;
  const walk = (id: number, s: Set<number>) =>
    activePeople()
      .filter((r) => r.managerId === id && !s.has(r.id))
      .forEach((r) => {
        s.add(r.id);
        indirect++;
        walk(r.id, s);
      });
  direct.forEach((d) => walk(d.id, new Set([p.id, d.id])));
  return {
    person: orgPerson(p),
    managers,
    directReports: direct.map(orgPerson),
    indirectReportCount: indirect
  };
});

// ------------------------------------------------------------------ workflows & delegations

const workflowView = (
  w: (typeof workflows extends () => infer T ? T : never)[number]
) => ({
  ...w,
  unitPath: unitPath(w.unitId),
  steps: w.steps.map((s, i) => ({
    level: i + 1,
    approverType: s.approverType,
    approverUserId: s.approverUserId ?? null,
    approverName: personById(s.approverUserId ?? -1)?.fullName ?? null,
    unitType: s.unitType ?? null
  }))
});

route('GET', '/admin/org/workflows/preview', ({ query }) => {
  const p = personById(query.userId);
  if (!p) return fail(404, 'Employee not found.');
  const type = query.requestType || 'LEAVE';
  // the most specific active workflow: the person's unit or the nearest unit above, then the company default
  let wf;
  let d = departmentById(p.departmentId);
  while (d && !wf) {
    const unitId = d.id;
    wf = workflows().find(
      (w) => w.active && w.requestType === type && w.unitId === unitId
    );
    d = d.parentId ? departmentById(d.parentId) : undefined;
  }
  wf =
    wf ||
    workflows().find(
      (w) => w.active && w.requestType === type && w.unitId == null
    );
  const approvers: { level: number; managerId: number; managerName: string }[] =
    [];
  const add = (x?: Person) => {
    if (x && x.id !== p.id && !approvers.some((a) => a.managerId === x.id))
      approvers.push({
        level: approvers.length + 1,
        managerId: x.id,
        managerName: x.fullName
      });
  };
  if (wf)
    wf.steps.forEach((s) => {
      if (s.approverType === 'REPORTING_MANAGER')
        add(personById(p.managerId ?? -1));
      else if (s.approverType === 'UNIT_HEAD') add(unitHeadFor(p));
      else if (s.approverType === 'PARENT_UNIT_HEAD') {
        const parent = departmentById(
          departmentById(p.departmentId)?.parentId ?? -1
        );
        add(parent ? unitHeadFor(p, parent.id) : undefined);
      } else if (s.approverType === 'UNIT_TYPE_HEAD') {
        let u = departmentById(p.departmentId);
        while (u && u.unitType !== s.unitType)
          u = u.parentId ? departmentById(u.parentId) : undefined;
        add(u?.headUserId ? personById(u.headUserId) : undefined);
      } else if (s.approverType === 'HR_ADMIN')
        add(people().find((x) => x.baseRole === 'HR_ADMIN' && x.id !== p.id));
      else if (s.approverType === 'SPECIFIC_USER')
        add(personById(s.approverUserId ?? -1));
    });
  else add(personById(p.managerId ?? -1));
  return {
    workflow: wf ? { id: wf.id, name: wf.name } : null,
    approvers,
    usesManualManagers: !wf
  };
});

route('GET', '/admin/org/workflows', () => workflows().map(workflowView));

const applyWorkflow = (w: any, body: any) => {
  if (body?.name !== undefined) w.name = String(body.name).trim();
  if (body?.requestType) w.requestType = body.requestType;
  if (body && 'unitId' in body) w.unitId = num(body.unitId);
  if (body?.active !== undefined) w.active = !!body.active;
  if (Array.isArray(body?.steps))
    w.steps = body.steps.map((s: any) => ({
      approverType: s.approverType,
      approverUserId: num(s.approverUserId),
      unitType: s.unitType || null
    }));
};
const checkWorkflow = (w: any) =>
  !w.name
    ? 'Name is required.'
    : !w.steps?.length
    ? 'Add at least one approval step.'
    : w.steps.some(
        (s: any) => s.approverType === 'SPECIFIC_USER' && !s.approverUserId
      )
    ? 'Choose the person for each "specific person" step.'
    : null;

route('POST', '/admin/org/workflows', ({ body }) => {
  const rows = workflows();
  const w: any = {
    id: nextId(rows),
    name: '',
    requestType: 'LEAVE',
    unitId: null,
    active: true,
    steps: []
  };
  applyWorkflow(w, body);
  const err = checkWorkflow(w);
  if (err) return fail(400, err);
  rows.push(w);
  save('org.workflows');
  return ok(workflowView(w), 'Workflow saved.');
});
route('PUT', '/admin/org/workflows/:id', ({ params, body }) => {
  const w = workflows().find((x) => x.id === Number(params.id));
  if (!w) return fail(404, 'Workflow not found.');
  const copy = JSON.parse(JSON.stringify(w));
  applyWorkflow(copy, body);
  const err = checkWorkflow(copy);
  if (err) return fail(400, err);
  Object.assign(w, copy);
  save('org.workflows');
  return ok(workflowView(w), 'Workflow saved.');
});
route('DELETE', '/admin/org/workflows/:id', ({ params }) => {
  const rows = workflows();
  const i = rows.findIndex((x) => x.id === Number(params.id));
  if (i < 0) return fail(404, 'Workflow not found.');
  rows.splice(i, 1);
  save('org.workflows');
  return ok(null, 'Workflow deleted.');
});

const delegationView = (
  d: (typeof delegations extends () => infer T ? T : never)[number]
) => {
  const today = ymd(new Date());
  return {
    ...d,
    delegatorName: personById(d.delegatorId)?.fullName,
    delegateName: personById(d.delegateId)?.fullName,
    inEffect: d.active && d.startDate <= today && d.endDate >= today
  };
};

route('GET', '/admin/org/delegations', () => delegations().map(delegationView));
const applyDelegation = (d: any, body: any) => {
  ['delegatorId', 'delegateId'].forEach(
    (k) => body && k in body && (d[k] = num(body[k]))
  );
  if (body?.startDate) d.startDate = String(body.startDate).slice(0, 10);
  if (body?.endDate) d.endDate = String(body.endDate).slice(0, 10);
  if (body && 'requestType' in body) d.requestType = body.requestType || null;
  if (body?.reason !== undefined) d.reason = body.reason || null;
  if (body?.active !== undefined) d.active = !!body.active;
};
const checkDelegation = (d: any) =>
  !d.delegatorId || !d.delegateId
    ? 'Choose both people.'
    : d.delegatorId === d.delegateId
    ? 'A person cannot delegate to themselves.'
    : !d.startDate || !d.endDate || d.endDate < d.startDate
    ? 'Check the dates.'
    : null;
route('POST', '/admin/org/delegations', ({ body }) => {
  const rows = delegations();
  const d: any = {
    id: nextId(rows),
    active: true,
    requestType: null,
    reason: null
  };
  applyDelegation(d, body);
  const err = checkDelegation(d);
  if (err) return fail(400, err);
  rows.push(d);
  save('org.delegations');
  return ok(delegationView(d), 'Delegation saved.');
});
route('PUT', '/admin/org/delegations/:id', ({ params, body }) => {
  const d = delegations().find((x) => x.id === Number(params.id));
  if (!d) return fail(404, 'Delegation not found.');
  const copy = { ...d };
  applyDelegation(copy, body);
  const err = checkDelegation(copy);
  if (err) return fail(400, err);
  Object.assign(d, copy);
  save('org.delegations');
  return ok(delegationView(d), 'Delegation saved.');
});
route('DELETE', '/admin/org/delegations/:id', ({ params }) => {
  const rows = delegations();
  const i = rows.findIndex((x) => x.id === Number(params.id));
  if (i < 0) return fail(404, 'Delegation not found.');
  rows.splice(i, 1);
  save('org.delegations');
  return ok(null, 'Delegation deleted.');
});
