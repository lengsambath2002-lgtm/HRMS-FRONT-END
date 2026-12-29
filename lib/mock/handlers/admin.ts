/**
 * Demo handlers: employees, login accounts and sign-up requests, roles, my profile and profile change
 * requests, devices, the platform (companies, platform admins), and public company / employee sign-up.
 */
import { fail, ok, route } from '../core';
import { dateTime, dayOffset, nextId, nowIso, save, table, ymd } from '../db';
import {
  BaseRole,
  COMPANY,
  DATA_SCOPE,
  DEMO_PASSWORD,
  ORG_ID,
  PERMISSIONS,
  Person,
  ROLE_NAMES,
  WORK_HOUR,
  departmentById,
  departmentDto,
  departments,
  me,
  people,
  personById,
  personByLogin,
  savePeople
} from '../people';
import {
  applyCompany,
  companySettings,
  logChange,
  recordHire
} from '../org-data';

// ================================================================== tables

const PERMISSION_LABELS: Record<string, string> = {
  'leave.manage': 'Manage leave requests',
  'overtime.manage': 'Manage overtime requests',
  'attendance.manage': 'Manage attendance',
  'leave.policy': 'Leave operations (balances & entitlements)',
  'overtime.policy': 'Overtime operations (balances & working days)',
  'attendance.policy':
    'Attendance operations (schedules, locations, check-in methods)',
  'employees.manage': 'Employee management',
  'users.manage': 'User management (sign-ups, logins, locks)',
  'departments.manage': 'Organization structure (units, heads)',
  'jobs.manage': 'Job levels, career grades & positions',
  'workflows.manage': 'Approval workflows & delegations',
  'roles.manage': 'Roles & permissions',
  'holidays.manage': 'Holidays & company events (calendar)',
  'policies.manage': 'Company policies (write & publish)',
  'settings.manage': 'Company settings (profile, sign-in)'
};

type Role = {
  id: number;
  name: string;
  description: string;
  baseRole: BaseRole;
  permissions: string[];
  system: boolean;
  dataScope: string | null;
};

const roles = () =>
  table<Role[]>('roles', () => {
    // one person holds the custom role so its member count is not zero
    const lead = personById(6);
    if (lead && lead.roleId === 2) {
      lead.roleId = 5;
      savePeople();
    }
    return [
      {
        id: 1,
        name: 'Employee',
        description: 'Every employee: own requests and records.',
        baseRole: 'USER',
        permissions: [],
        system: true,
        dataScope: null
      },
      {
        id: 2,
        name: 'Manager',
        description: 'Approves the requests of their team.',
        baseRole: 'MANAGER_ADMIN',
        permissions: PERMISSIONS.MANAGER_ADMIN,
        system: true,
        dataScope: null
      },
      {
        id: 3,
        name: 'HR Admin',
        description: 'Runs HR for the whole company.',
        baseRole: 'HR_ADMIN',
        permissions: Object.keys(PERMISSION_LABELS),
        system: true,
        dataScope: null
      },
      {
        id: 4,
        name: 'CEO',
        description: 'Sees the whole company and approves at the top.',
        baseRole: 'CEO',
        permissions: PERMISSIONS.CEO,
        system: true,
        dataScope: null
      },
      {
        id: 5,
        name: 'Team Lead',
        description:
          'Leads a small team: approves leave and checks attendance.',
        baseRole: 'MANAGER_ADMIN',
        permissions: ['leave.manage', 'attendance.manage'],
        system: false,
        dataScope: 'OWN_UNIT'
      }
    ];
  });

/** Login state of each account, by login id (missing = an ordinary active account). */
type Account = {
  locked?: boolean;
  failedCount?: number;
  enabled?: boolean;
  removed?: boolean;
  mustChangePassword?: boolean;
  hasPassword?: boolean;
  createdAt?: string;
  lastLoginAt?: string | null;
};
const accounts = () =>
  table<Record<string, Account>>('accounts', () => ({
    'bora.tep': {
      locked: true,
      failedCount: 5,
      lastLoginAt: dateTime(-3, 8, 52)
    },
    'piseth.ros': { hasPassword: false },
    // imported people without a login yet
    'chheang.ratha': { hasPassword: false, lastLoginAt: null },
    'sovannarith.chanmony': { hasPassword: false, lastLoginAt: null },
    'dalin.keo': { hasPassword: false, lastLoginAt: null },
    'vuthy.san': { hasPassword: false, lastLoginAt: null },
    'sreypov.lim': { hasPassword: false, lastLoginAt: null },
    'makara.chea': { hasPassword: false, lastLoginAt: null }
  }));
const account = (loginId: string): Account =>
  accounts()[loginId.toLowerCase()] || {};
const setAccount = (loginId: string, patch: Account) => {
  const all = accounts();
  all[loginId.toLowerCase()] = { ...all[loginId.toLowerCase()], ...patch };
  save('accounts');
};

type Signup = {
  userId: string;
  flnm: string;
  eml: string;
  clph_NO: string;
  dvsn_CD: string;
  jbcl_NM: string;
  emp_NO: string | null;
  createdAt: string;
};
const signups = () =>
  table<Signup[]>('signups', () => [
    {
      userId: 'chenda.sam',
      flnm: 'Chenda Sam',
      eml: 'chenda.sam@example.com',
      clph_NO: '012 555 201',
      dvsn_CD: 'ENG',
      jbcl_NM: 'Data Analyst',
      emp_NO: null,
      createdAt: dateTime(-1, 14, 20)
    },
    {
      userId: 'rotha.kong',
      flnm: 'Rotha Kong',
      eml: 'rotha.kong@example.com',
      clph_NO: '012 555 202',
      dvsn_CD: 'SALES',
      jbcl_NM: 'Sales Associate',
      emp_NO: null,
      createdAt: dateTime(-2, 10, 5)
    },
    {
      userId: 'nimol.chea',
      flnm: 'Nimol Chea',
      eml: 'nimol.chea@example.com',
      clph_NO: '012 555 203',
      dvsn_CD: 'FIN',
      jbcl_NM: 'Finance Assistant',
      emp_NO: null,
      createdAt: dateTime(-4, 9, 40)
    }
  ]);

type Device = {
  id: number;
  userId: number;
  deviceId: string;
  model: string;
  osType: string;
  osVersion: string;
  createdAt: string;
  status: 'PENDING' | 'ACTIVE' | 'INACTIVE';
};
const devices = () =>
  table<Device[]>('devices', () => {
    const phones: [number, string, string, string, Device['status'], number][] =
      [
        [1, 'iPhone 15', 'IOS', '18.1', 'ACTIVE', -200],
        [2, 'Pixel 8', 'ANDROID', '15', 'ACTIVE', -180],
        [3, 'Galaxy S23', 'ANDROID', '14', 'ACTIVE', -150],
        [4, 'iPhone 14', 'IOS', '17.6', 'ACTIVE', -140],
        [6, 'iPhone 13', 'IOS', '17.4', 'ACTIVE', -100],
        [9, 'Galaxy A54', 'ANDROID', '14', 'ACTIVE', -90],
        [12, 'iPhone 15 Pro', 'IOS', '18.0', 'INACTIVE', -60],
        [7, 'Redmi Note 13', 'ANDROID', '14', 'PENDING', -1],
        [11, 'iPhone 16', 'IOS', '18.2', 'PENDING', 0]
      ];
    return phones.map(([userId, model, osType, osVersion, status, day], i) => ({
      id: i + 1,
      userId,
      deviceId: `DEMO-${osType.slice(0, 3)}-${(0x1a2b + i * 4093)
        .toString(16)
        .toUpperCase()}`,
      model,
      osType,
      osVersion,
      createdAt: dateTime(day, 8, 10 + i),
      status
    }));
  });

type ProfileChange = {
  id: number;
  userId: number;
  field: string;
  oldValue: string | null;
  newValue: string | null;
  note: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN';
  createdAt: string;
  decidedAt: string | null;
  decisionNote: string | null;
  decidedBy: number | null;
};
const FREE_FIELDS = [
  'phone',
  'address',
  'emergencyContactName',
  'emergencyContactPhone',
  'profilePhoto'
];
const CHECKED_FIELDS = [
  'fullName',
  'khmerName',
  'koreanName',
  'gender',
  'dateOfBirth',
  'email',
  'edu',
  'topikLevel'
];

const profileChanges = () =>
  table<ProfileChange[]>('profileChanges', () => {
    const lina = personById(4);
    const vanna = personById(3);
    const malis = personById(11);
    return [
      {
        id: 1,
        userId: 4,
        field: 'fullName',
        oldValue: lina?.fullName ?? null,
        newValue: 'Lina Heng Sok',
        note: 'Married last month',
        status: 'PENDING',
        createdAt: dateTime(-1, 11, 15),
        decidedAt: null,
        decisionNote: null,
        decidedBy: null
      },
      {
        id: 2,
        userId: 3,
        field: 'dateOfBirth',
        oldValue: vanna?.dateOfBirth ?? null,
        newValue: '1993-04-12',
        note: 'The date on file is wrong',
        status: 'PENDING',
        createdAt: dateTime(-2, 16, 40),
        decidedAt: null,
        decisionNote: null,
        decidedBy: null
      },
      {
        id: 3,
        userId: 11,
        field: 'email',
        oldValue: 'malis.roeun.old@example.com',
        newValue: malis?.email ?? 'malis.roeun@example.com',
        note: null,
        status: 'APPROVED',
        createdAt: dateTime(-12, 9, 0),
        decidedAt: dateTime(-11, 10, 0),
        decisionNote: null,
        decidedBy: 1
      }
    ];
  });

type Company = {
  id: string;
  name: string;
  code: string;
  status: 'PENDING' | 'ACTIVE' | 'SUSPENDED' | 'REJECTED' | 'CLOSED';
  plan?: string | null;
  employeeLimit?: number | null;
  trialEndsAt?: string | null;
  closedAt?: string | null;
  deleteAfter?: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  address: string | null;
  reason: string | null;
  createdAt: string;
  approvedAt: string | null;
  employeeCount: number;
  adminId: string | null;
  adminName: string | null;
  adminEmail: string | null;
};
const companies = () =>
  table<Company[]>('platform.companies', () => [
    {
      id: 'ORG_DEMO0002',
      name: 'Riverside Logistics',
      code: 'RIVER-2002',
      status: 'ACTIVE',
      contactEmail: 'office@riverside.example.com',
      contactPhone: '023 900 100',
      address: 'Phnom Penh',
      reason: null,
      createdAt: '2025-03-02T10:00:00',
      approvedAt: '2025-03-02T15:30:00',
      employeeCount: 42,
      adminId: 'river.hr',
      adminName: 'Sothea Lim',
      adminEmail: 'hr@riverside.example.com'
    },
    {
      id: 'ORG_DEMO0003',
      name: 'Mekong Bakery Co.',
      code: 'MEKONG-3003',
      status: 'PENDING',
      contactEmail: 'hello@mekongbakery.example.com',
      contactPhone: '012 700 300',
      address: 'Siem Reap',
      reason: null,
      createdAt: dateTime(-1, 17, 5),
      approvedAt: null,
      employeeCount: 1,
      adminId: 'mekong.owner',
      adminName: 'Ratana Chhim',
      adminEmail: 'owner@mekongbakery.example.com'
    },
    {
      id: 'ORG_DEMO0004',
      name: 'Angkor Print House',
      code: 'ANGKOR-4004',
      status: 'SUSPENDED',
      contactEmail: 'admin@angkorprint.example.com',
      contactPhone: null,
      address: 'Battambang',
      reason: 'Subscription unpaid',
      createdAt: '2025-06-11T09:00:00',
      approvedAt: '2025-06-12T09:00:00',
      employeeCount: 8,
      adminId: 'angkor.admin',
      adminName: 'Vibol Seng',
      adminEmail: 'admin@angkorprint.example.com'
    }
  ]);

// ================================================================== helpers

const roleOf = (p: Person) =>
  roles().find((r) => r.id === p.roleId) ||
  roles().find((r) => r.baseRole === p.baseRole);
const isHr = (loginId: string | null) => me(loginId).baseRole === 'HR_ADMIN';
const hrOnly = (loginId: string | null) =>
  isHr(loginId) ? null : fail(403, 'You do not have permission to do this.');

function loginStatus(p: Person): string {
  const a = account(p.loginId);
  if (a.removed || a.enabled === false) return 'DISABLED';
  if (a.locked) return 'LOCKED';
  if (a.hasPassword === false) return 'NO_PASSWORD';
  if (a.mustChangePassword) return 'MUST_CHANGE_PASSWORD';
  return 'ACTIVE';
}

function employeeView(p: Person, viewer?: Person) {
  const d = departmentById(p.departmentId);
  const r = roleOf(p);
  return {
    id: p.id,
    userId: p.loginId,
    fullName: p.fullName,
    email: p.email,
    phone: p.phone,
    position: p.position,
    employeeNo: p.employeeNo,
    gender: p.gender,
    dateOfBirth: p.dateOfBirth,
    hiredDate: p.hiredDate,
    profilePhoto: p.profilePhoto,
    departmentId: d?.id ?? null,
    departmentName: d?.name ?? null,
    roleId: r?.id ?? p.roleId,
    roleName: r?.name ?? ROLE_NAMES[p.baseRole],
    baseRole: p.baseRole,
    activeStatus: p.activeStatus,
    loginStatus: loginStatus(p),
    updatedAt: (p as any).updatedAt || `${p.hiredDate}T09:00:00`,
    self: viewer?.id === p.id
  };
}

/** The user-management row shape (allUser, detail). */
function umsUser(p: Person) {
  const mgr = personById(p.managerId ?? -1);
  const mgr2 = personById(p.manager2Id ?? -1);
  const extra = p as any;
  return {
    id: p.id,
    name: p.fullName,
    fullName: p.fullName,
    loginId: p.loginId,
    role: [p.baseRole],
    roles: [p.baseRole],
    email: p.email,
    internal_id: p.employeeNo,
    internalId: p.employeeNo,
    etrDT: p.hiredDate,
    hiredDate: p.hiredDate,
    phone: p.phone,
    profilePhoto: p.profilePhoto,
    department: departmentDto(departmentById(p.departmentId)),
    position: p.position,
    jobType: p.jobType,
    gender: p.gender,
    dateOfBirth: p.dateOfBirth,
    khmerName: p.khmerName ?? null,
    koreanName: extra.koreanName ?? null,
    edu: extra.edu ?? null,
    topikLevel: extra.topikLevel ?? null,
    remark: extra.remark ?? null,
    contract: extra.contractId
      ? contracts().find((c) => c.id === extra.contractId) ?? null
      : null,
    defaultWorkHour: WORK_HOUR,
    default_work_hour: WORK_HOUR,
    attExceptions: [],
    managerUserDto: {
      userId: p.id,
      userName: p.fullName,
      loginId: p.loginId,
      managers: [mgr, mgr2]
        .map((m, i) =>
          m
            ? {
                managerId: m.id,
                managerName: m.fullName,
                loginId: m.loginId,
                level: i + 1
              }
            : null
        )
        .filter(Boolean)
    },
    updatedBy: 'hr.admin',
    updatedAd: (p as any).updatedAt || `${p.hiredDate}T09:00:00`,
    availableChecking: 'Y',
    activeStatus: p.activeStatus,
    multiDevices: 'N'
  };
}

const contracts = () => [
  { id: 1, name: 'Permanent' },
  { id: 2, name: 'Fixed term (1 year)' },
  { id: 3, name: 'Probation' },
  { id: 4, name: 'Internship' }
];

/** Account row of /v1/auth/list-users (isUsed Y = account, N = sign-up request). */
function accountView(p: Person) {
  const d = departmentById(p.departmentId);
  const a = account(p.loginId);
  return {
    id: p.loginId,
    userId: p.loginId,
    use_INTT_ID: ORG_ID,
    companyName: COMPANY.name,
    flnm: p.fullName,
    eml: p.email,
    clph_NO: p.phone,
    clph_NTNL_CD: '+855',
    dvsn_CD: d?.departmentCode ?? null,
    dvsn_NM: d?.name ?? null,
    jbcl_NM: p.position,
    emp_NO: p.employeeNo,
    prfl_PHTG: p.profilePhoto,
    isUsed: 'Y',
    enabled: !a.removed && a.enabled !== false,
    locked: !!a.locked,
    hasPassword: a.hasPassword !== false,
    mustChangePassword: !!a.mustChangePassword,
    createdAt: a.createdAt || `${p.hiredDate}T09:00:00`,
    lastLoginAt:
      a.lastLoginAt ??
      (p.demo ? nowIso() : dateTime(-(p.id % 6) - 1, 8, 30 + p.id))
  };
}
function signupView(s: Signup) {
  const d = departments().find((x) => x.departmentCode === s.dvsn_CD);
  return {
    id: s.userId,
    userId: s.userId,
    use_INTT_ID: ORG_ID,
    companyName: COMPANY.name,
    flnm: s.flnm,
    eml: s.eml,
    clph_NO: s.clph_NO,
    clph_NTNL_CD: '+855',
    dvsn_CD: s.dvsn_CD,
    dvsn_NM: d?.name ?? s.dvsn_CD,
    jbcl_NM: s.jbcl_NM,
    emp_NO: s.emp_NO,
    prfl_PHTG: null,
    isUsed: 'N',
    isMember: 'N',
    enabled: true,
    locked: false,
    hasPassword: false,
    mustChangePassword: false,
    createdAt: s.createdAt,
    lastLoginAt: null
  };
}

const tempPassword = (loginId: string) => ({
  userId: loginId,
  emailSent: false,
  temporaryPassword: DEMO_PASSWORD
});

const loginIdTaken = (id: string) =>
  !!personByLogin(id) ||
  signups().some((s) => s.userId.toLowerCase() === id.toLowerCase());
const ID_PATTERN = /^[A-Za-z0-9._\-@]{3,100}$/;

function nextEmployeeNo() {
  const n = people().reduce(
    (m, p) => Math.max(m, Number(String(p.employeeNo).replace(/\D/g, '')) || 0),
    1000
  );
  return `EMP-${n + 1}`;
}

/** Adds a person to the company (HR adds an employee, or approves a sign-up). */
function addPerson(
  fields: Partial<Person> & { loginId: string; fullName: string },
  by: string | null
): Person {
  const rows = people();
  const dept = departmentById(fields.departmentId) || departments()[0];
  const role =
    roles().find((r) => r.id === Number(fields.roleId)) || roles()[0];
  const p: Person = {
    id: nextId(rows),
    loginId: fields.loginId,
    fullName: fields.fullName,
    email:
      fields.email === ''
        ? ''
        : fields.email ||
          `${fields.loginId.replace(/[^a-z0-9.]/gi, '')}@example.com`,
    phone: fields.phone || '',
    gender: (fields.gender as any) || 'MALE',
    position: fields.position || 'Staff',
    departmentId: dept?.id ?? 0,
    baseRole: role.baseRole,
    roleId: role.id,
    managerId:
      fields.managerId ??
      (dept?.headUserId && dept.headUserId !== -1 ? dept.headUserId : null),
    hiredDate: fields.hiredDate || ymd(new Date()),
    dateOfBirth: fields.dateOfBirth || '',
    employeeNo: fields.employeeNo || nextEmployeeNo(),
    jobType: dept && (dept.id === 2 || dept.parentId === 2) ? 'SW' : 'NON_SW',
    profilePhoto: fields.profilePhoto || null,
    activeStatus: 'Y',
    // new demo accounts sign in with the demo password
    demo: true
  };
  rows.push(p);
  savePeople();
  setAccount(p.loginId, {
    createdAt: nowIso(),
    mustChangePassword: true,
    lastLoginAt: null
  });
  recordHire(p, by);
  logChange(
    'EMPLOYEE',
    p.id,
    'HIRE',
    `${p.fullName} joined ${dept?.name ?? 'the company'}`,
    me(by)
  );
  return p;
}

function applyEmployee(p: Person, body: any) {
  const str = (k: string) =>
    body?.[k] !== undefined && body[k] !== null
      ? String(body[k]).trim()
      : undefined;
  const set = (k: keyof Person, v: any) =>
    v !== undefined && ((p as any)[k] = v);
  set('fullName', str('fullName') || undefined);
  set('email', str('email'));
  set('phone', str('phone'));
  set('position', str('position'));
  set('employeeNo', str('employeeNo'));
  set('gender', str('gender') || undefined);
  set('dateOfBirth', str('dateOfBirth'));
  set('hiredDate', str('hiredDate'));
  if (body?.departmentId && departmentById(body.departmentId))
    p.departmentId = Number(body.departmentId);
  if (body?.roleId) {
    const r = roles().find((x) => x.id === Number(body.roleId));
    if (r) {
      p.roleId = r.id;
      p.baseRole = r.baseRole;
    }
  }
  (p as any).updatedAt = nowIso();
}

const lastHr = (p: Person) =>
  p.baseRole === 'HR_ADMIN' &&
  people().filter((x) => x.baseRole === 'HR_ADMIN' && x.activeStatus !== 'N')
    .length <= 1;

// ================================================================== employees

route('GET', '/admin/employees', ({ query, userId }) => {
  const viewer = me(userId);
  const q = (query.q || '').trim().toLowerCase();
  return people()
    .filter(
      (p) =>
        (!query.status || p.activeStatus === query.status) &&
        (!query.departmentId ||
          String(p.departmentId) === String(query.departmentId)) &&
        (!q ||
          [p.fullName, p.loginId, p.email, p.employeeNo, p.position].some((v) =>
            (v || '').toLowerCase().includes(q)
          ))
    )
    .map((p) => employeeView(p, viewer));
});

route('GET', '/admin/employees/:id', ({ params, userId }) => {
  const p = personById(params.id);
  return p ? employeeView(p, me(userId)) : fail(404, 'Employee not found.');
});

route('POST', '/admin/employees', ({ body, userId }) => {
  const id = String(body?.userId || '').trim();
  if (!ID_PATTERN.test(id))
    return fail(
      400,
      'Login ID must be 3-100 characters: letters, numbers, . _ - @'
    );
  if (loginIdTaken(id)) return fail(409, `The ID ${id} is already used.`);
  if (!String(body?.fullName || '').trim())
    return fail(400, 'Full name is required.');
  // like the server: createLogin false adds the person without a login (email optional)
  const withLogin = body?.createLogin !== false;
  const email = String(body?.email || '').trim();
  if (withLogin && !email)
    return fail(
      400,
      'Email is required (the temporary password is sent there).'
    );
  const p = addPerson(
    {
      loginId: id,
      fullName: String(body.fullName).trim(),
      email,
      phone: body.phone,
      position: body.position,
      employeeNo: body.employeeNo,
      gender: body.gender,
      dateOfBirth: body.dateOfBirth,
      hiredDate: body.hiredDate,
      departmentId: Number(body.departmentId) || undefined,
      roleId: Number(body.roleId) || undefined
    },
    userId
  );
  if (!withLogin) {
    setAccount(p.loginId, { hasPassword: false, mustChangePassword: false });
    p.demo = false;
    savePeople();
  }
  return ok(
    {
      ...employeeView(p, me(userId)),
      login: withLogin ? tempPassword(p.loginId) : null
    },
    'Employee added.'
  );
});

route('PUT', '/admin/employees/:id', ({ params, body, userId }) => {
  const p = personById(params.id);
  if (!p) return fail(404, 'Employee not found.');
  if (body && 'email' in body && !String(body.email ?? '').trim())
    return fail(
      400,
      'Email is required (the temporary password is sent there).'
    );
  if (
    body?.roleId &&
    lastHr(p) &&
    roles().find((r) => r.id === Number(body.roleId))?.baseRole !== 'HR_ADMIN'
  )
    return fail(
      400,
      "This is the company's last HR admin. Make someone else HR admin first."
    );
  applyEmployee(p, body);
  savePeople();
  return ok(employeeView(p, me(userId)), 'Employee updated.');
});

route('POST', '/admin/employees/:id/deactivate', ({ params, userId }) => {
  const p = personById(params.id);
  if (!p) return fail(404, 'Employee not found.');
  if (p.id === me(userId).id)
    return fail(400, 'You cannot deactivate yourself.');
  if (lastHr(p))
    return fail(
      400,
      "This is the company's last HR admin. Make someone else HR admin first."
    );
  p.activeStatus = 'N';
  savePeople();
  return ok(employeeView(p, me(userId)), 'Employee deactivated.');
});
route('POST', '/admin/employees/:id/activate', ({ params, userId }) => {
  const p = personById(params.id);
  if (!p) return fail(404, 'Employee not found.');
  p.activeStatus = 'Y';
  savePeople();
  return ok(employeeView(p, me(userId)), 'Employee activated.');
});
route('POST', '/admin/employees/:id/login', ({ params }) => {
  const p = personById(params.id);
  if (!p) return fail(404, 'Employee not found.');
  p.demo = true;
  savePeople();
  setAccount(p.loginId, {
    enabled: true,
    removed: false,
    locked: false,
    failedCount: 0,
    hasPassword: true,
    mustChangePassword: true
  });
  return ok(tempPassword(p.loginId), 'Login created.');
});

// ================================================================== user management (legacy UMS)

const activeUsers = () =>
  people().filter((p) => p.activeStatus !== 'N' && !account(p.loginId).removed);

route('GET', '/admin/user_management/users', () =>
  ok(activeUsers().map(umsUser), 'Get all users successfully')
);
route(
  'PUT',
  '/admin/user_management/users/:loginId/remove',
  ({ params, userId }) => {
    const p = personByLogin(params.loginId);
    if (!p) return fail(404, 'User not found.');
    if (p.id === me(userId).id) return fail(400, 'You cannot remove yourself.');
    p.activeStatus = 'N';
    savePeople();
    setAccount(p.loginId, { removed: true, enabled: false });
    return ok(null, 'User removed.');
  }
);

route('GET', '/admin/user_management/organization', ({ query }) => {
  const page = Number(query.page) || 0;
  const size = Number(query.size) || 10;
  const all = activeUsers().map(umsUser);
  return {
    content: all.slice(page * size, page * size + size),
    totalElements: all.length,
    totalPages: Math.ceil(all.length / size),
    number: page,
    size
  };
});
route('POST', '/admin/user_management/sync', () =>
  ok(null, 'Users are up to date.')
);
route('GET', '/admin/user_management/getAllContract', () => contracts());
route('GET', '/admin/user_management/contracts', () => contracts());
route('GET', '/admin/user_management/get/all/user/role/:role', ({ params }) =>
  ok(
    activeUsers()
      .filter(
        (p) =>
          params.role === 'ALL' ||
          p.baseRole === params.role ||
          (params.role === 'MANAGER_ADMIN' && p.baseRole !== 'USER')
      )
      .map(umsUser),
    'Get users successfully'
  )
);
route(
  'PUT',
  '/admin/user_management/update/user/:loginIds/role/:roles',
  ({ params }) => {
    const order: BaseRole[] = ['HR_ADMIN', 'CEO', 'MANAGER_ADMIN', 'USER'];
    const wanted = String(params.roles).split(',') as BaseRole[];
    const base = order.find((r) => wanted.includes(r));
    if (!base) return fail(400, 'Unknown role.');
    const targets = String(params.loginIds)
      .split(',')
      .map((id) => personByLogin(id))
      .filter(Boolean) as Person[];
    if (base !== 'HR_ADMIN' && targets.some(lastHr))
      return fail(
        400,
        "This is the company's last HR admin. Make someone else HR admin first."
      );
    targets.forEach((p) => {
      p.baseRole = base;
      p.roleId =
        roles().find((r) => r.system && r.baseRole === base)?.id ?? p.roleId;
    });
    savePeople();
    return ok(null, 'Role updated.');
  }
);
route('POST', '/admin/user_management/insert_user', ({ body, userId }) => {
  const id = String(body?.userId || '').trim();
  if (!id) return fail(400, 'User ID is required.');
  if (personByLogin(id))
    return ok(umsUser(personByLogin(id)!), 'User already exists.');
  const dept = departments().find(
    (d) =>
      d.departmentCode === body?.dvsn_CD ||
      String(d.id) === String(body?.dvsn_CD)
  );
  const p = addPerson(
    {
      loginId: id,
      fullName: body?.flnm || id,
      email: body?.eml,
      phone: body?.clph_NO,
      position: body?.jbcl_NM,
      employeeNo: body?.emp_NO,
      departmentId: dept?.id
    },
    userId
  );
  return ok(umsUser(p), 'User added.');
});
route('PUT', '/summary/delete-auth', ({ body }) => {
  const p = personByLogin(body?.userId);
  if (p) setAccount(p.loginId, { removed: true, enabled: false });
  return ok(null, 'Account removed.');
});
route('GET', '/summary/positions', () =>
  Array.from(new Set(people().map((p) => p.position))).sort()
);

// managers of users (legacy "assign managers")
route('GET', '/admin/manage-user/findAlluserManager', () =>
  people()
    .filter((p) => p.baseRole !== 'USER' && p.activeStatus !== 'N')
    .map((p) => ({
      id: p.id,
      userId: p.id,
      name: p.fullName,
      fullName: p.fullName,
      loginId: p.loginId,
      position: p.position
    }))
);
route('GET', '/admin/manage-user/:loginIds/managers', ({ params }) =>
  String(params.loginIds)
    .split(',')
    .map((id) => personByLogin(id))
    .filter(Boolean)
    .map((p) => umsUser(p!).managerUserDto)
);
const assignManagers = ({ params, body }: any) => {
  const list: any[] = Array.isArray(body)
    ? body
    : body?.managers || body?.managerIds || [];
  const first = list[0];
  const mgrId = Number(
    typeof first === 'object'
      ? first?.managerId ?? first?.id ?? first?.userId
      : first
  );
  const mgr = list.length
    ? personById(mgrId) ||
      personByLogin(first?.managerLoginId ?? first?.loginId ?? first)
    : undefined;
  const second = list.find((x: any) => Number(x?.level) === 2);
  const mgr2 = second ? personByLogin(second.managerLoginId) : undefined;
  String(params.loginIds)
    .split(',')
    .forEach((id: string) => {
      const p = personByLogin(id);
      if (!p) return;
      // an empty list removes every approver (like the server)
      if (!list.length) {
        p.managerId = null;
        p.manager2Id = null;
        return;
      }
      if (mgr && mgr.id !== p.id) p.managerId = mgr.id;
      p.manager2Id = mgr2 && mgr2.id !== p.id ? mgr2.id : null;
    });
  savePeople();
  return ok(null, 'Managers assigned.');
};
route('POST', '/admin/manage-user/:loginIds/assign-managers', assignManagers);
route('PUT', '/admin/manage-user/:loginIds/assign-managers', assignManagers);

// employee detail with leave balance (UMS detail page)
route('GET', '/admin/leave_balance/get/leave_balance/:id', ({ params }) => {
  const p = personById(params.id) || personByLogin(params.id);
  if (!p) return fail(404, 'User not found.');
  const u = umsUser(p);
  return ok(
    {
      user: u,
      leaveType: {
        annual_leave_available: 18 - (p.id % 5),
        sick_leave_available: 7,
        special_leave_available: 3,
        maternity_leave_available: p.gender === 'FEMALE' ? 90 : 0,
        work_related_leave_available: 5
      },
      managers: u.managerUserDto.managers
    },
    'OK'
  );
});
route(
  'PUT',
  '/admin/leave_balance/update/leave_balance/:id',
  ({ params, body }) => {
    const p = personById(params.id) || personByLogin(params.id);
    if (!p) return fail(404, 'User not found.');
    const b = body || {};
    applyEmployee(p, {
      fullName: b.fullName ?? b.name,
      email: b.email,
      phone: b.phone,
      position: b.position,
      gender: b.gender,
      dateOfBirth: b.dateOfBirth,
      hiredDate: b.hiredDate ?? b.etrDT,
      employeeNo: b.internalId ?? b.internal_id,
      departmentId: b.departmentId ?? b.department?.id
    });
    ['khmerName', 'koreanName', 'edu', 'topikLevel', 'remark'].forEach(
      (k) => b[k] !== undefined && ((p as any)[k] = b[k])
    );
    if (b.contractId ?? b.contract?.id)
      (p as any).contractId = Number(b.contractId ?? b.contract.id);
    const mgr =
      b.managerIds?.[0] ??
      b.managers?.[0]?.id ??
      b.managers?.[0]?.managerId ??
      b.firstManagerId;
    if (mgr && personById(mgr)) p.managerId = Number(mgr);
    savePeople();
    return ok(umsUser(p), 'User information updated.');
  }
);

// work hours used by the UMS edit dialog (same office hours as everywhere in the demo)
route('GET', '/admin/hourset/getAllHourSet', () => [WORK_HOUR]);
route('GET', '/admin/WorkHour_set/AllWorkHOurs', () => [WORK_HOUR.workHourSet]);

// ================================================================== accounts & sign-up requests (/v1/auth)

route('GET', '/v1/auth/list-users', () => [
  ...signups().map(signupView),
  ...people()
    .filter((p) => !account(p.loginId).removed)
    .map(accountView)
]);

function approveSignup(loginId: string, extra: any, by: string | null) {
  const list = signups();
  const i = list.findIndex(
    (s) => s.userId.toLowerCase() === String(loginId).toLowerCase()
  );
  if (i < 0) return fail(404, 'Sign-up request not found.');
  const s = list[i];
  const dept =
    departments().find(
      (d) =>
        d.departmentCode === (extra?.dvsn_CD || s.dvsn_CD) ||
        String(d.id) === String(extra?.dvsn_CD)
    ) || departments().find((d) => d.departmentCode === s.dvsn_CD);
  const p = addPerson(
    {
      loginId: s.userId,
      fullName: extra?.flnm || s.flnm,
      email: extra?.eml || s.eml,
      phone: extra?.clph_NO || s.clph_NO,
      position: extra?.jbcl_NM || s.jbcl_NM,
      employeeNo: extra?.emp_NO || s.emp_NO || undefined,
      departmentId: dept?.id
    },
    by
  );
  list.splice(i, 1);
  save('signups');
  return ok(tempPassword(p.loginId), 'User approved.');
}

route(
  'DELETE',
  '/v1/auth/approve/:userId',
  ({ params, userId }) =>
    hrOnly(userId) || approveSignup(params.userId, null, userId)
);
route(
  'POST',
  '/v1/auth/approve-request',
  ({ body, userId }) =>
    hrOnly(userId) || approveSignup(body?.userId, body, userId)
);
route('DELETE', '/v1/auth/remove-request/:userId', ({ params, userId }) => {
  const denied = hrOnly(userId);
  if (denied) return denied;
  const list = signups();
  const i = list.findIndex(
    (s) => s.userId.toLowerCase() === params.userId.toLowerCase()
  );
  if (i >= 0) {
    list.splice(i, 1);
    save('signups');
    return ok(null, 'Request removed.');
  }
  const p = personByLogin(params.userId);
  if (!p) return fail(404, 'Sign-up request not found.');
  setAccount(p.loginId, { removed: true, enabled: false });
  return ok(null, 'Request removed.');
});
route('DELETE', '/v1/auth/remove-auth/:userId', ({ params, userId }) => {
  const p = personByLogin(params.userId);
  if (!p) return fail(404, 'Account not found.');
  if (p.id === me(userId).id)
    return fail(400, 'You cannot disable your own sign-in.');
  setAccount(p.loginId, { enabled: false });
  return ok(null, 'Sign-in disabled.');
});
route('POST', '/v1/auth/admin/reset-password/:userId', ({ params, userId }) => {
  const denied = hrOnly(userId);
  if (denied) return denied;
  const p = personByLogin(params.userId);
  if (!p) return fail(404, 'Account not found.');
  p.demo = true;
  savePeople();
  setAccount(p.loginId, {
    locked: false,
    failedCount: 0,
    hasPassword: true,
    mustChangePassword: true,
    enabled: true
  });
  return ok(tempPassword(p.loginId), 'Temporary password issued.');
});
route(
  'GET',
  '/v1/auth/users/:userId',
  ({ params, userId }) => {
    const s = signups().find(
      (x) => x.userId.toLowerCase() === params.userId.toLowerCase()
    );
    const p = personByLogin(params.userId);
    if (!s && !p) return fail(404, 'User is not found.');
    const view = s ? signupView(s) : accountView(p!);
    if (userId && isHr(userId)) return view;
    return {
      userId: view.userId,
      eml: view.eml.replace(/^(.).*(@.*)$/, '$1***$2')
    };
  },
  { open: true }
);
route('GET', '/v1/auth/users/:userId/:orgId', ({ params }) => {
  const p = personByLogin(params.userId);
  return p ? accountView(p) : fail(404, 'User is not found.');
});
route('GET', '/v1/auth/badge-counts', () => ({
  pendingSignups: signups().length,
  lockedAccounts: people().filter((p) => account(p.loginId).locked).length,
  pendingDevices: devices().filter((d) => d.status === 'PENDING').length,
  pendingProfileChanges: profileChanges().filter((c) => c.status === 'PENDING')
    .length
}));
route('GET', '/v1/auth/lock-account', () =>
  people()
    .filter((p) => account(p.loginId).locked)
    .map((p) => ({
      userId: p.loginId,
      count: Math.max(account(p.loginId).failedCount || 0, 1),
      locked: true
    }))
);
route('DELETE', '/v1/auth/reset-lock/:userId', ({ params }) => {
  const p = personByLogin(params.userId);
  if (!p) return fail(404, 'Account not found.');
  setAccount(p.loginId, { locked: false, failedCount: 0 });
  return ok(null, 'Account unlocked.');
});

// ================================================================== public sign-up

const mask = (e: string) => e.replace(/^(.)[^@]*(@.*)$/, '$1***$2');
const companyByCode = (code: string) =>
  String(code || '')
    .trim()
    .toLowerCase() === COMPANY.code.toLowerCase()
    ? COMPANY
    : null;

route(
  'GET',
  '/v1/company/code/:code',
  ({ params }) => {
    applyCompany();
    const c = companyByCode(params.code);
    if (!c)
      return fail(
        404,
        `Unknown company code. Ask your HR for it. (Demo code: ${COMPANY.code})`
      );
    return {
      code: c.code,
      name: c.name,
      logo: null,
      brandColor: c.brandColor,
      departments: [...departments()]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((d) => ({ code: d.departmentCode, name: d.name }))
    };
  },
  { open: true }
);

route(
  'GET',
  '/v1/auth/register/check-id',
  ({ query }) => {
    const id = String(query.id || '').trim();
    if (!ID_PATTERN.test(id))
      return {
        available: false,
        message: 'Use 3-100 characters: letters, numbers, . _ - @'
      };
    return loginIdTaken(id)
      ? { available: false, message: 'This ID is already used.' }
      : { available: true };
  },
  { open: true }
);
route(
  'POST',
  '/v1/auth/register/send-code',
  ({ body }) =>
    ok(
      { eml: mask(String(body?.eml || '')) },
      'We sent a code to your email (demo: any 6 digits work).'
    ),
  { open: true }
);
route(
  'POST',
  '/v1/auth/register/verify-email',
  ({ body }) => {
    if (!/^\d{6}$/.test(String(body?.code || '').trim()))
      return fail(400, 'Enter the 6-digit code.');
    return ok(
      { emailToken: `demo-proof-${Date.now().toString(36)}`, eml: body?.eml },
      'Email verified.'
    );
  },
  { open: true }
);
route(
  'POST',
  '/v1/auth/register',
  ({ body }) => {
    const b = body || {};
    const id = String(b.userId || '').trim();
    if (!ID_PATTERN.test(id))
      return fail(
        400,
        'ID must be 3-100 characters: letters, numbers, . _ - @'
      );
    if (!String(b.flnm || '').trim())
      return fail(400, 'Full name is required.');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(b.eml || '')))
      return fail(400, 'A valid email is required.');
    if (!companyByCode(b.companyCode || COMPANY.code))
      return fail(400, 'Unknown company code. Ask your HR for it.');
    if (!departments().some((d) => d.departmentCode === b.dvsn_CD))
      return fail(400, 'Unknown department.');
    if (loginIdTaken(id)) return fail(409, 'This ID is already used.');
    if (!b.emailToken) return fail(400, 'Verify your email first.');
    signups().unshift({
      userId: id,
      flnm: String(b.flnm).trim(),
      eml: String(b.eml).trim(),
      clph_NO: String(b.clph_NO || ''),
      dvsn_CD: b.dvsn_CD,
      jbcl_NM: String(b.jbcl_NM || '').trim() || 'Staff',
      emp_NO: b.emp_NO || null,
      createdAt: nowIso()
    });
    save('signups');
    return ok(
      {
        userId: id,
        eml: mask(String(b.eml)),
        isUsed: 'N',
        companyName: COMPANY.name
      },
      'Your request has been sent to HR for approval.'
    );
  },
  { open: true }
);

route(
  'POST',
  '/v1/company/send-code',
  ({ body }) =>
    ok(
      { eml: mask(String(body?.eml || '')) },
      'We sent a code to your email (demo: any 6 digits work).'
    ),
  { open: true }
);
route(
  'POST',
  '/v1/company/register',
  ({ body }) => {
    const b = body || {};
    const name = String(b.companyName || '').trim();
    const id = String(b.userId || '').trim();
    if (!name) return fail(400, 'Company name is required.');
    if (!ID_PATTERN.test(id))
      return fail(
        400,
        'ID must be 3-100 characters: letters, numbers, . _ - @'
      );
    if (
      loginIdTaken(id) ||
      companies().some((c) => c.adminId?.toLowerCase() === id.toLowerCase())
    )
      return fail(409, 'This ID is already used.');
    if (!/^\d{6}$/.test(String(b.otpCode || '').trim()))
      return fail(400, 'Enter the 6-digit code.');
    const list = companies();
    const n = list.length + 5;
    const code = `${
      name
        .replace(/[^a-z]/gi, '')
        .slice(0, 6)
        .toUpperCase() || 'CO'
    }-${1000 + n * 111}`;
    const c: Company = {
      id: `ORG_DEMO${String(n).padStart(4, '0')}`,
      name,
      code,
      status: 'PENDING',
      contactEmail: b.eml || null,
      contactPhone: b.companyPhone || null,
      address: b.companyAddress || null,
      reason: null,
      createdAt: nowIso(),
      approvedAt: null,
      employeeCount: 1,
      adminId: id,
      adminName: b.flnm || id,
      adminEmail: b.eml || null
    };
    list.unshift(c);
    save('platform.companies');
    return ok(
      {
        companyId: c.id,
        companyName: c.name,
        companyCode: c.code,
        status: c.status,
        userId: id
      },
      'Your company was registered. A platform admin will review it.'
    );
  },
  { open: true }
);

// ================================================================== company settings (branding)

// Settings > Company: company details kept in the companySettings table
const companyInfo = () =>
  table<Record<string, any>>('settings.companyInfo', () => ({
    taxId: '100-20-30405',
    phone: '023 999 888',
    email: 'office@example.com',
    address: 'Street 271, Toul Tompoung, Chamkarmon, Phnom Penh',
    hrContactName: 'Sophea Chan',
    hrContactTitle: 'HR Manager',
    hrContactPhone: '012 345 678',
    hrContactEmail: 'hr.admin@example.com',
    seal: null
  }));
const companyInfoView = () => ({
  id: COMPANY.id,
  code: COMPANY.code,
  name: COMPANY.name,
  ...companyInfo(),
  plan: 'TRIAL',
  employeeLimit: 50,
  trialEndsAt: new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10),
  activeEmployeeCount: people().filter((p) => p.activeStatus !== 'N').length
});
route('GET', '/v1/company/info', () => companyInfoView());
route('PUT', '/v1/company/info', ({ body }) => {
  if (body?.name !== undefined && !String(body.name).trim())
    return fail(400, 'Enter the company name.');
  const info = companyInfo();
  Object.keys(body || {}).forEach((k) => {
    if (k === 'name') COMPANY.name = String(body.name).trim();
    else if (k in info || k === 'seal') info[k] = body[k] || null;
  });
  save('settings.companyInfo');
  return ok(companyInfoView(), 'Company information saved.');
});
route('GET', '/v1/company/hr-contact', () => {
  const i = companyInfo();
  return {
    company: COMPANY.name,
    name: i.hrContactName,
    title: i.hrContactTitle,
    phone: i.hrContactPhone,
    email: i.hrContactEmail
  };
});
route('PUT', '/v1/company/branding', ({ body }) => {
  const s = companySettings();
  ['brandColor', 'defaultHourSetId', 'googleDomains', 'logo', 'icon'].forEach(
    (k) => {
      if (body?.[k] !== undefined) s[k] = body[k];
    }
  );
  save('companySettings');
  applyCompany();
  return ok(
    {
      id: COMPANY.id,
      name: COMPANY.name,
      code: COMPANY.code,
      logo: s.logo ?? null,
      icon: s.icon ?? null,
      brandColor: COMPANY.brandColor,
      defaultHourSetId: COMPANY.defaultHourSetId,
      googleDomains: s.googleDomains ?? []
    },
    'Saved.'
  );
});

// ================================================================== roles

function roleView(r: Role) {
  return {
    ...r,
    permissions:
      r.baseRole === 'HR_ADMIN'
        ? Object.keys(PERMISSION_LABELS)
        : r.permissions,
    effectiveScope: r.dataScope || DATA_SCOPE[r.baseRole],
    members: people().filter(
      (p) => p.activeStatus !== 'N' && roleOf(p)?.id === r.id
    ).length
  };
}

route('GET', '/admin/roles/permissions', () =>
  Object.entries(PERMISSION_LABELS).map(([key, label]) => ({ key, label }))
);

route('GET', '/admin/roles/admins', ({ userId }) =>
  people()
    .filter((p) => p.baseRole === 'HR_ADMIN' && p.activeStatus !== 'N')
    .map((p) => ({
      loginId: p.loginId,
      name: p.fullName,
      email: p.email,
      position: p.position,
      department: departmentById(p.departmentId)?.name,
      profilePhoto: p.profilePhoto,
      you: p.loginId === userId
    }))
);
route('POST', '/admin/roles/admins/:loginId', ({ params }) => {
  const p = personByLogin(params.loginId);
  if (!p) return fail(404, 'Employee not found.');
  p.baseRole = 'HR_ADMIN';
  p.roleId = 3;
  savePeople();
  return ok(null, `${p.fullName} is now an HR admin.`);
});
route('DELETE', '/admin/roles/admins/:loginId', ({ params }) => {
  const p = personByLogin(params.loginId);
  if (!p) return fail(404, 'Employee not found.');
  if (lastHr(p)) return fail(400, 'The company needs at least one HR admin.');
  p.baseRole = 'USER';
  p.roleId = 1;
  savePeople();
  return ok(null, `${p.fullName} is no longer an HR admin.`);
});

route('GET', '/admin/roles', () => roles().map(roleView));

function applyRole(r: Role, body: any, isNew: boolean): string | null {
  if (body?.name !== undefined) {
    const name = String(body.name).trim();
    if (!name) return 'Role name is required.';
    if (name.length > 60) return 'Role name is too long.';
    if (
      roles().some(
        (x) => x.id !== r.id && x.name.toLowerCase() === name.toLowerCase()
      )
    )
      return `A role named "${name}" already exists.`;
    if (r.system && !isNew && name !== r.name)
      return 'Built-in roles cannot be renamed.';
    r.name = name;
  }
  if (body?.description !== undefined) r.description = body.description || '';
  if (body?.baseRole && body.baseRole !== r.baseRole) {
    if (r.system && !isNew)
      return 'The access level of a built-in role cannot be changed.';
    if (!['USER', 'MANAGER_ADMIN', 'HR_ADMIN', 'CEO'].includes(body.baseRole))
      return 'Access level must be USER, MANAGER_ADMIN, HR_ADMIN or CEO.';
    r.baseRole = body.baseRole;
  }
  if (body && 'dataScope' in body) {
    if (
      body.dataScope &&
      !['COMPANY', 'UNIT_TREE', 'OWN_UNIT', 'SELF'].includes(body.dataScope)
    )
      return 'Scope must be COMPANY, UNIT_TREE, OWN_UNIT or SELF.';
    r.dataScope = body.dataScope || null;
  }
  if (Array.isArray(body?.permissions)) {
    const bad = body.permissions.find((k: string) => !PERMISSION_LABELS[k]);
    if (bad) return `Unknown permission: ${bad}`;
    r.permissions = body.permissions;
  }
  return null;
}

route('POST', '/admin/roles', ({ body }) => {
  const rows = roles();
  const r: Role = {
    id: nextId(rows),
    name: '',
    description: '',
    baseRole: 'USER',
    permissions: [],
    system: false,
    dataScope: null
  };
  const err =
    applyRole(r, body, true) || (!r.name ? 'Role name is required.' : null);
  if (err) return fail(400, err);
  rows.push(r);
  save('roles');
  return ok(roleView(r), 'Role created.');
});
route('PUT', '/admin/roles/:id', ({ params, body }) => {
  const r = roles().find((x) => x.id === Number(params.id));
  if (!r) return fail(404, 'Role not found.');
  if (
    r.system &&
    r.baseRole === 'HR_ADMIN' &&
    (body?.permissions || body?.dataScope)
  )
    return fail(
      400,
      'The built-in HR Admin role always has every permission and cannot be changed.'
    );
  const copy = { ...r };
  const err = applyRole(copy, body, false);
  if (err) return fail(400, err);
  Object.assign(r, copy);
  // members follow the role's access level
  people()
    .filter((p) => p.roleId === r.id)
    .forEach((p) => (p.baseRole = r.baseRole));
  savePeople();
  save('roles');
  return ok(roleView(r), 'Role saved.');
});
route('DELETE', '/admin/roles/:id', ({ params }) => {
  const rows = roles();
  const r = rows.find((x) => x.id === Number(params.id));
  if (!r) return fail(404, 'Role not found.');
  if (r.system) return fail(400, 'Built-in roles cannot be deleted.');
  const n = roleView(r).members;
  if (n > 0)
    return fail(
      400,
      `${n} employee(s) have this role. Give them another role first.`
    );
  rows.splice(rows.indexOf(r), 1);
  save('roles');
  return ok(null, 'Role deleted.');
});

// ================================================================== my profile & profile changes

const fieldValue = (p: Person, f: string): string | null => {
  const v = (p as any)[f];
  return v === undefined || v === null || v === '' ? null : String(v);
};

function changeView(c: ProfileChange, withEmployee = false) {
  const p = personById(c.userId);
  return {
    id: c.id,
    field: c.field,
    oldValue: c.oldValue,
    newValue: c.newValue,
    note: c.note,
    status: c.status,
    createdAt: c.createdAt,
    decidedAt: c.decidedAt,
    decisionNote: c.decisionNote,
    decidedBy: personById(c.decidedBy ?? -1)?.fullName ?? null,
    ...(withEmployee && p
      ? {
          employee: {
            id: p.id,
            loginId: p.loginId,
            name: p.fullName,
            internalId: p.employeeNo,
            department: departmentById(p.departmentId)?.name ?? '',
            position: p.position
          }
        }
      : {})
  };
}

function myProfile(p: Person) {
  const extra = p as any;
  return {
    profile: {
      loginId: p.loginId,
      name: p.fullName,
      fullName: p.fullName,
      khmerName: p.khmerName ?? null,
      koreanName: extra.koreanName ?? null,
      gender: p.gender,
      dateOfBirth: p.dateOfBirth || null,
      email: p.email,
      edu: extra.edu ?? null,
      topikLevel: extra.topikLevel ?? null,
      phone: p.phone || null,
      address: extra.address ?? 'Phnom Penh, Cambodia',
      emergencyContactName: extra.emergencyContactName ?? null,
      emergencyContactPhone: extra.emergencyContactPhone ?? null,
      profilePhoto: p.profilePhoto,
      position: p.position,
      department: departmentById(p.departmentId)?.name ?? null,
      internalId: p.employeeNo,
      hiredDate: p.hiredDate,
      jobType: p.jobType,
      contract: extra.contractId
        ? contracts().find((c) => c.id === extra.contractId)?.name ?? null
        : 'Permanent'
    },
    freeFields: FREE_FIELDS,
    checkedFields: CHECKED_FIELDS,
    changes: profileChanges()
      .filter((c) => c.userId === p.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 30)
      .map((c) => changeView(c))
  };
}

route('GET', '/v1/me/profile', ({ userId }) => myProfile(me(userId)));

route('PATCH', '/v1/me/profile/contact', ({ body, userId }) => {
  const p = me(userId);
  const entries = Object.entries(body || {});
  if (!entries.length) return fail(400, 'Nothing to save.');
  for (const [field, raw] of entries) {
    if (!FREE_FIELDS.includes(field))
      return fail(
        400,
        CHECKED_FIELDS.includes(field)
          ? `HR must confirm a change to ${field}. Send a change request instead.`
          : 'This detail is managed by HR.'
      );
    const v =
      raw === null || raw === undefined ? '' : String(raw).trim().slice(0, 300);
    if (
      (field === 'phone' || field === 'emergencyContactPhone') &&
      v &&
      !/^[+\d][\d\s-]{5,19}$/.test(v)
    )
      return fail(400, 'Enter a valid phone number.');
    (p as any)[field] = v || (field === 'profilePhoto' ? null : '');
  }
  (p as any).updatedAt = nowIso();
  savePeople();
  return ok(myProfile(p), 'Saved.');
});

route('POST', '/v1/me/profile/changes', ({ body, userId }) => {
  const p = me(userId);
  const fields: Record<string, any> = body?.fields || {};
  if (!Object.keys(fields).length) return fail(400, 'Nothing to change.');
  const rows = profileChanges();
  let made = 0;
  for (const [field, raw] of Object.entries(fields)) {
    if (!CHECKED_FIELDS.includes(field))
      return fail(
        400,
        FREE_FIELDS.includes(field)
          ? `You can change ${field} yourself.`
          : 'This detail is managed by HR.'
      );
    const v =
      raw === null || raw === undefined || String(raw).trim() === ''
        ? null
        : String(raw).trim().slice(0, 300);
    if (field === 'email' && v && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v))
      return fail(400, 'Enter a valid email.');
    if (field === 'fullName' && !v)
      return fail(400, 'Full name cannot be empty.');
    const old = fieldValue(p, field);
    if (old === v) continue;
    rows
      .filter(
        (c) => c.userId === p.id && c.field === field && c.status === 'PENDING'
      )
      .forEach((c) => {
        c.status = 'WITHDRAWN';
        c.decidedAt = nowIso();
        c.decisionNote = 'Replaced by a newer request';
      });
    rows.push({
      id: nextId(rows),
      userId: p.id,
      field,
      oldValue: old,
      newValue: v,
      note: body?.note ? String(body.note).slice(0, 300) : null,
      status: 'PENDING',
      createdAt: nowIso(),
      decidedAt: null,
      decisionNote: null,
      decidedBy: null
    });
    made++;
  }
  if (!made) return fail(400, 'These are already your current details.');
  save('profileChanges');
  return ok(myProfile(p), 'Sent to HR.');
});

route('POST', '/v1/me/profile/changes/:id/withdraw', ({ params, userId }) => {
  const p = me(userId);
  const c = profileChanges().find(
    (x) => x.id === Number(params.id) && x.userId === p.id
  );
  if (!c) return fail(404, 'Change request not found.');
  if (c.status !== 'PENDING')
    return fail(409, 'HR already decided this request.');
  c.status = 'WITHDRAWN';
  c.decidedAt = nowIso();
  save('profileChanges');
  return ok(myProfile(p), 'Withdrawn.');
});

route(
  'GET',
  '/admin/profile-changes/pending-count',
  () => profileChanges().filter((c) => c.status === 'PENDING').length
);
route('GET', '/admin/profile-changes', ({ query, userId }) => {
  const denied = hrOnly(userId);
  if (denied) return denied;
  const s = String(query.status || '').toUpperCase();
  return profileChanges()
    .filter((c) => !s || s === 'ALL' || c.status === s)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((c) => changeView(c, true));
});
const decide =
  (approve: boolean) =>
  ({ params, body, userId }: any) => {
    const denied = hrOnly(userId);
    if (denied) return denied;
    const c = profileChanges().find((x) => x.id === Number(params.id));
    if (!c) return fail(404, 'Change request not found.');
    if (c.status !== 'PENDING')
      return fail(409, 'This request is already closed.');
    const note = body?.note ? String(body.note).trim() : '';
    if (!approve && !note)
      return fail(400, 'Tell the employee why the change is rejected.');
    if (approve) {
      const p = personById(c.userId);
      if (p) {
        (p as any)[c.field] =
          c.newValue ?? (c.field === 'fullName' ? p.fullName : null);
        (p as any).updatedAt = nowIso();
        savePeople();
      }
    }
    c.status = approve ? 'APPROVED' : 'REJECTED';
    c.decidedAt = nowIso();
    c.decidedBy = me(userId).id;
    c.decisionNote = note || null;
    save('profileChanges');
    return ok(
      changeView(c, true),
      approve ? 'Change approved.' : 'Change rejected.'
    );
  };
route('POST', '/admin/profile-changes/:id/approve', decide(true));
route('POST', '/admin/profile-changes/:id/reject', decide(false));

// ================================================================== devices

function deviceView(d: Device) {
  const p = personById(d.userId);
  return {
    id: d.id,
    userId: d.userId,
    username: p?.fullName ?? '',
    loginId: p?.loginId,
    internalId: p?.employeeNo,
    model: d.model,
    osType: d.osType,
    osVersion: d.osVersion,
    deviceId: d.deviceId,
    createdAt: d.createdAt,
    status: d.status
  };
}
const findDevice = (deviceId: string, userId?: any) =>
  devices().find(
    (d) =>
      d.deviceId === deviceId &&
      (userId === undefined || d.userId === Number(userId))
  );

route('GET', '/admin/device-management/devices', () =>
  [...devices()]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(deviceView)
);
route('GET', '/admin/device-management/pending-approvals', () =>
  devices()
    .filter((d) => d.status === 'PENDING')
    .map(deviceView)
);
route('GET', '/admin/device-management/device/:userId', ({ params }) =>
  devices()
    .filter((d) => d.userId === Number(params.userId))
    .map(deviceView)
);
route('POST', '/admin/device-management/process-approval', ({ body }) => {
  const d = findDevice(String(body?.deviceId), body?.userId);
  if (!d) return fail(404, 'Device not found.');
  if (body?.approved) d.status = 'ACTIVE';
  else devices().splice(devices().indexOf(d), 1);
  save('devices');
  return ok(null, body?.approved ? 'Device approved.' : 'Device rejected.');
});
route(
  'PATCH',
  '/admin/device-management/device/:deviceId/:userId/status',
  ({ params, query }) => {
    const d = findDevice(params.deviceId, params.userId);
    if (!d) return fail(404, 'Device not found.');
    d.status = query.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';
    save('devices');
    return ok(deviceView(d), 'Device updated.');
  }
);
route('DELETE', '/admin/device-management/devices/:ids', ({ params }) => {
  const ids = String(params.ids).split(',');
  const rows = devices();
  const before = rows.length;
  for (let i = rows.length - 1; i >= 0; i--)
    if (ids.includes(rows[i].deviceId) || ids.includes(String(rows[i].id)))
      rows.splice(i, 1);
  if (rows.length === before) return fail(404, 'Device not found.');
  save('devices');
  return ok(null, 'Device removed.');
});

// ================================================================== platform (all companies)

function demoCompany(): Company {
  applyCompany();
  const hr = people().find((p) => p.baseRole === 'HR_ADMIN');
  return {
    id: COMPANY.id,
    name: COMPANY.name,
    code: COMPANY.code,
    status: COMPANY.status as Company['status'],
    contactEmail: hr?.email ?? null,
    contactPhone: '023 000 111',
    address: 'Phnom Penh',
    reason: null,
    createdAt: COMPANY.createdAt,
    approvedAt: COMPANY.approvedAt,
    employeeCount: people().filter((p) => p.activeStatus !== 'N').length,
    adminId: hr?.loginId ?? null,
    adminName: hr?.fullName ?? null,
    adminEmail: hr?.email ?? null,
    // the demo platform admin works in the demo company
    mine: true,
    admins: people()
      .filter((p) => p.baseRole === 'HR_ADMIN')
      .map((p) => ({
        userId: p.loginId,
        fullName: p.fullName,
        email: p.email,
        active: p.activeStatus !== 'N'
      }))
  } as Company;
}
const allCompanies = () => [demoCompany(), ...companies()];
const platformOnly = (userId: string | null) =>
  me(userId).platformAdmin
    ? null
    : fail(403, 'Only platform admins can do this.');

route('GET', '/platform/companies/stats', () => {
  const list = allCompanies();
  const n = (s: string) => list.filter((c) => c.status === s).length;
  return {
    active: n('ACTIVE'),
    pending: n('PENDING'),
    suspended: n('SUSPENDED'),
    rejected: n('REJECTED'),
    closed: n('CLOSED'),
    employees: list.reduce((a, c) => a + c.employeeCount, 0),
    activeUsers30d: people().filter((p) => p.activeStatus !== 'N').length,
    // new companies per week, last 12 weeks, oldest first (weeks start on Monday)
    signupsByWeek: Array.from({ length: 12 }, (_, i) => {
      const monday = new Date();
      monday.setHours(0, 0, 0, 0);
      monday.setDate(
        monday.getDate() - ((monday.getDay() + 6) % 7) - (11 - i) * 7
      );
      const next = new Date(monday);
      next.setDate(next.getDate() + 7);
      return {
        weekStart: ymd(monday),
        count: list.filter((c) => {
          const at = c.createdAt ? new Date(c.createdAt) : null;
          return at != null && at >= monday && at < next;
        }).length
      };
    })
  };
});
// With ?page: one page {content, pagination} and an optional ?q search, as the server does.
route('GET', '/platform/companies', ({ query }) => {
  const list = allCompanies().filter(
    (c) => !query.status || query.status === 'ALL' || c.status === query.status
  );
  if (query.page == null) return list;
  const q = String(query.q || '')
    .trim()
    .toLowerCase();
  const found = list.filter(
    (c) =>
      !q ||
      [c.name, c.code, c.contactEmail]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
  );
  const size = Math.min(100, Math.max(1, Number(query.size) || 20));
  const page = Math.max(0, Number(query.page) || 0);
  const pages = Math.max(1, Math.ceil(found.length / size));
  const content = found.slice(page * size, page * size + size);
  return {
    content,
    pagination: {
      first: page === 0,
      last: page >= pages - 1,
      size,
      total_pages: pages,
      current_page: page,
      current_total_elements: content.length,
      total_elements: found.length,
      empty: content.length === 0
    }
  };
});
route('GET', '/platform/companies/:id', ({ params, userId }) => {
  const denied = platformOnly(userId);
  if (denied) return denied;
  const c = allCompanies().find((x) => x.id === params.id);
  if (!c) return fail(404, 'Company not found.');
  const demo = c.id === COMPANY.id;
  const active = people().filter((p) => p.activeStatus !== 'N');
  return {
    ...c,
    activeEmployeeCount: demo ? active.length : c.employeeCount,
    activeUsers30d: demo ? active.length : 0,
    lastActivityAt: demo ? nowIso() : null,
    // only the demo company has a sample organization
    units: demo
      ? departments().map((d) => ({
          id: d.id,
          parentId: d.parentId,
          code: d.departmentCode,
          name: d.name,
          type: d.unitType,
          active: true,
          headName: d.headUserId
            ? personById(d.headUserId)?.fullName ?? null
            : null,
          headcount: active.filter((p) => p.departmentId === d.id).length
        }))
      : []
  };
});

const editCompany = (
  id: string,
  fn: (c: Company) => string | null,
  message: string
) => {
  if (id === COMPANY.id)
    return fail(400, 'The demo company itself cannot be changed here.');
  const c = companies().find((x) => x.id === id);
  if (!c) return fail(404, 'Company not found.');
  const err = fn(c);
  if (err) return fail(400, err);
  save('platform.companies');
  return ok(c, message);
};
route(
  'PUT',
  '/platform/companies/:id',
  ({ params, body, userId }) =>
    platformOnly(userId) ||
    editCompany(
      params.id,
      (c) => {
        ['name', 'contactEmail', 'contactPhone', 'address'].forEach(
          (k) => body?.[k] !== undefined && ((c as any)[k] = body[k])
        );
        return null;
      },
      'Company updated.'
    )
);
route(
  'POST',
  '/platform/companies/:id/approve',
  ({ params, userId }) =>
    platformOnly(userId) ||
    editCompany(
      params.id,
      (c) => {
        if (c.status !== 'PENDING')
          return 'Only a waiting company can be approved.';
        c.status = 'ACTIVE';
        c.approvedAt = nowIso();
        c.reason = null;
        if (!c.plan) {
          c.plan = 'TRIAL';
          c.employeeLimit = 50;
          c.trialEndsAt = daysFromNow(30);
        }
        return null;
      },
      'Company approved.'
    )
);
route(
  'POST',
  '/platform/companies/:id/reject',
  ({ params, body, userId }) =>
    platformOnly(userId) ||
    editCompany(
      params.id,
      (c) => {
        if (!String(body?.reason || '').trim()) return 'Give a reason.';
        c.status = 'REJECTED';
        c.reason = body.reason;
        return null;
      },
      'Company rejected.'
    )
);
route(
  'POST',
  '/platform/companies/:id/suspend',
  ({ params, body, userId }) =>
    platformOnly(userId) ||
    editCompany(
      params.id,
      (c) => {
        if (!String(body?.reason || '').trim()) return 'Give a reason.';
        c.status = 'SUSPENDED';
        c.reason = body.reason;
        return null;
      },
      'Company suspended.'
    )
);
route(
  'POST',
  '/platform/companies/:id/reactivate',
  ({ params, userId }) =>
    platformOnly(userId) ||
    editCompany(
      params.id,
      (c) => {
        c.status = 'ACTIVE';
        c.reason = null;
        return null;
      },
      'Company reactivated.'
    )
);
const daysFromNow = (n: number) =>
  new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const PLAN_NAMES = ['TRIAL', 'STARTER', 'STANDARD', 'ENTERPRISE'];
route(
  'PUT',
  '/platform/companies/:id/plan',
  ({ params, body, userId }) =>
    platformOnly(userId) ||
    editCompany(
      params.id,
      (c) => {
        const plan = String(body?.plan || '').toUpperCase();
        if (!PLAN_NAMES.includes(plan)) return 'Choose a plan.';
        const limit =
          body?.employeeLimit == null || body.employeeLimit === ''
            ? null
            : Number(body.employeeLimit);
        if (limit != null && (!Number.isInteger(limit) || limit < 1))
          return 'The employee limit must be at least 1.';
        if (plan === 'TRIAL' && !body?.trialEndsAt)
          return 'Give the last day of the trial.';
        c.plan = plan;
        c.employeeLimit = limit;
        c.trialEndsAt = plan === 'TRIAL' ? body.trialEndsAt : null;
        return null;
      },
      'Plan updated.'
    )
);
route(
  'POST',
  '/platform/companies/:id/close',
  ({ params, body, userId }) =>
    platformOnly(userId) ||
    editCompany(
      params.id,
      (c) => {
        if (c.status !== 'ACTIVE' && c.status !== 'SUSPENDED')
          return 'Only active or suspended companies can be closed.';
        if (!String(body?.reason || '').trim()) return 'Give a reason.';
        c.status = 'CLOSED';
        c.reason = body.reason;
        c.closedAt = nowIso();
        c.deleteAfter = daysFromNow(30);
        return null;
      },
      'Company closed.'
    )
);
route(
  'POST',
  '/platform/companies/:id/reopen',
  ({ params, userId }) =>
    platformOnly(userId) ||
    editCompany(
      params.id,
      (c) => {
        if (c.status !== 'CLOSED')
          return 'Only closed companies can be reopened.';
        c.status = 'ACTIVE';
        c.reason = null;
        c.closedAt = null;
        c.deleteAfter = null;
        return null;
      },
      'Company reopened.'
    )
);
route(
  'GET',
  '/platform/companies/:id/export',
  ({ userId }) =>
    platformOnly(userId) ||
    fail(400, 'Data export is not available in the demo.')
);
route(
  'POST',
  '/platform/companies/:orgId/users/:userId/reset-password',
  ({ params, body, userId }) => {
    const denied = platformOnly(userId);
    if (denied) return denied;
    if (!String(body?.reason ?? '').trim())
      return fail(400, 'Give a reason. It is kept in the record.');
    if (params.orgId === COMPANY.id) {
      const p = personByLogin(params.userId);
      if (!p) return fail(404, 'User not found.');
      setAccount(p.loginId, { locked: false, failedCount: 0 });
    }
    activityLog().unshift({
      id: nextId(activityLog()),
      orgId: params.orgId,
      companyName:
        allCompanies().find((c) => c.id === params.orgId)?.name ?? params.orgId,
      action: 'RESET_PASSWORD',
      actorUserId: userId ?? '',
      actorName: me(userId).fullName,
      targetUserId: params.userId,
      reason: String(body.reason).trim(),
      createdAt: nowIso()
    });
    save('platformActivity');
    // only the user sees the temporary password (by email)
    return ok(
      { userId: params.userId, emailSent: true },
      'A temporary password was emailed.'
    );
  }
);

/** What platform admins did (demo: password resets only). */
const activityLog = () => table<any>('platformActivity', () => []);
route('GET', '/platform/activity', ({ query, userId }) => {
  const denied = platformOnly(userId);
  if (denied) return denied;
  const orgId = query.orgId;
  return activityLog().filter((a: any) => !orgId || a.orgId === orgId);
});
route('GET', '/platform/admins/lookup', ({ query, userId }) => {
  const denied = platformOnly(userId);
  if (denied) return denied;
  const p = personByLogin(query.userId ?? '');
  if (!p || query.orgId !== ORG_ID)
    return fail(404, 'No account with this login ID in that company.');
  return {
    userId: p.loginId,
    orgId: ORG_ID,
    companyName: COMPANY.name,
    fullName: p.fullName,
    email: p.email,
    me: p.loginId === userId,
    active: p.activeStatus !== 'N',
    platformAdmin: !!p.platformAdmin
  };
});

const platformAdmins = () =>
  table<
    {
      orgId: string;
      userId: string;
      fullName: string;
      email: string;
      lastLoginAt: string;
    }[]
  >('platform.admins', () => [
    {
      orgId: 'ORG_DEMO0002',
      userId: 'river.hr',
      fullName: 'Sothea Lim',
      email: 'hr@riverside.example.com',
      lastLoginAt: dateTime(-6, 10, 0)
    }
  ]);
route('GET', '/platform/admins', ({ userId }) => [
  ...people()
    .filter((p) => p.platformAdmin)
    .map((p) => ({
      userId: p.loginId,
      orgId: ORG_ID,
      companyName: COMPANY.name,
      fullName: p.fullName,
      email: p.email,
      lastLoginAt: p.loginId === userId ? nowIso() : dateTime(-2, 9, 0),
      me: p.loginId === userId
    })),
  ...platformAdmins().map((a) => ({
    ...a,
    companyName: companies().find((c) => c.id === a.orgId)?.name ?? a.orgId,
    me: false
  }))
]);
route('POST', '/platform/admins', ({ body, userId }) => {
  const denied = platformOnly(userId);
  if (denied) return denied;
  const orgId = String(body?.orgId || ORG_ID);
  const loginId = String(body?.userId || '').trim();
  if (orgId === ORG_ID) {
    const p = personByLogin(loginId);
    if (!p) return fail(404, 'User not found in this company.');
    p.platformAdmin = true;
    savePeople();
    return ok(null, `${p.fullName} is now a platform admin.`);
  }
  const c = companies().find((x) => x.id === orgId);
  if (!c) return fail(404, 'Company not found.');
  if (c.adminId !== loginId)
    return fail(404, 'User not found in this company.');
  if (
    !platformAdmins().some((a) => a.orgId === orgId && a.userId === loginId)
  ) {
    platformAdmins().push({
      orgId,
      userId: loginId,
      fullName: c.adminName || loginId,
      email: c.adminEmail || '',
      lastLoginAt: dayOffset(-1) + 'T09:00:00'
    });
    save('platform.admins');
  }
  return ok(null, 'Platform admin added.');
});
route('DELETE', '/platform/admins/:orgId/:userId', ({ params, userId }) => {
  const denied = platformOnly(userId);
  if (denied) return denied;
  if (params.orgId === ORG_ID) {
    const p = personByLogin(params.userId);
    if (!p) return fail(404, 'User not found.');
    if (p.loginId === userId) return fail(400, 'You cannot remove yourself.');
    p.platformAdmin = false;
    savePeople();
  } else {
    const rows = platformAdmins();
    const i = rows.findIndex(
      (a) => a.orgId === params.orgId && a.userId === params.userId
    );
    if (i >= 0) rows.splice(i, 1);
    save('platform.admins');
  }
  return ok(null, 'Platform admin removed.');
});
