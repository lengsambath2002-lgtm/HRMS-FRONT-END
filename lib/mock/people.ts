/**
 * The demo company, its departments and people, shared by every handler.
 * All names, emails and phone numbers are invented (emails use the reserved example.com domain).
 */
import { save, table } from './db';

export const ORG_ID = 'ORG_DEMO0001';
export const COMPANY = {
  id: ORG_ID,
  name: 'E-HRMS Demo',
  code: 'DEMO-1001',
  status: 'ACTIVE',
  lat: 11.5564,
  lng: 104.9282,
  range: 100,
  checkInMethods: 'MOBILE,QR,MACHINE',
  createdAt: '2025-01-06T09:00:00',
  approvedAt: '2025-01-06T09:05:00',
  brandColor: null as string | null,
  googleDomains: null,
  defaultHourSetId: 1
};

/** Password for every demo account (shown on the sign-in page in demo mode). */
export const DEMO_PASSWORD = 'Demo@1234';

export type BaseRole = 'HR_ADMIN' | 'MANAGER_ADMIN' | 'USER' | 'CEO';

export type Person = {
  id: number;
  loginId: string;
  fullName: string;
  khmerName?: string;
  email: string;
  phone: string;
  gender: 'MALE' | 'FEMALE';
  position: string;
  departmentId: number;
  baseRole: BaseRole;
  roleId: number;
  /** Line manager (level-1 approver). */
  managerId: number | null;
  /** Level-2 approver (optional). */
  manager2Id?: number | null;
  hiredDate: string;
  dateOfBirth: string;
  employeeNo: string;
  jobType: 'SW' | 'NON_SW';
  profilePhoto: string | null;
  activeStatus: 'Y' | 'N';
  /** Can sign in with DEMO_PASSWORD. */
  demo?: boolean;
  platformAdmin?: boolean;
};

export type Department = {
  id: number;
  name: string;
  departmentCode: string;
  parentId: number | null;
  headUserId: number | null;
  unitType: 'COMPANY' | 'DIVISION' | 'DEPARTMENT' | 'TEAM';
  description: string | null;
  sortOrder: number;
};

const D = (
  id: number,
  name: string,
  code: string,
  parentId: number | null,
  headUserId: number | null,
  unitType: Department['unitType'] = 'DEPARTMENT'
): Department => ({
  id,
  name,
  departmentCode: code,
  parentId,
  headUserId,
  unitType,
  description: null,
  sortOrder: id
});

export const departments = () =>
  table<Department[]>('departments', () => [
    D(1, 'Human Resources', 'HR', null, 1),
    D(2, 'Engineering', 'ENG', null, 2),
    D(3, 'Sales & Marketing', 'SALES', null, 9),
    D(4, 'Finance', 'FIN', null, 12),
    D(5, 'Mobile Team', 'ENG-MOBILE', 2, 6, 'TEAM'),
    D(6, 'Web Team', 'ENG-WEB', 2, 2, 'TEAM'),
    D(7, 'Payroll Team', 'FIN-PAY', 4, 12, 'TEAM')
  ]);

let n = 0;
const P = (
  loginId: string,
  fullName: string,
  gender: Person['gender'],
  position: string,
  departmentId: number,
  baseRole: BaseRole,
  managerId: number | null,
  extra: Partial<Person> = {}
): Person => {
  n += 1;
  const roleId = { USER: 1, MANAGER_ADMIN: 2, HR_ADMIN: 3, CEO: 4 }[baseRole];
  return {
    id: n,
    loginId,
    fullName,
    email: `${loginId.replace(/[^a-z0-9.]/gi, '')}@example.com`,
    phone: `012 ${String(300000 + n * 1371).slice(0, 3)} ${String(
      100 + n * 37
    ).slice(-3)}`,
    gender,
    position,
    departmentId,
    baseRole,
    roleId,
    managerId,
    hiredDate: `20${18 + (n % 7)}-0${1 + (n % 9)}-1${n % 9}`,
    dateOfBirth: `199${n % 10}-0${1 + (n % 9)}-2${n % 8}`,
    employeeNo: `EMP-${String(1000 + n)}`,
    jobType: departmentId === 2 || departmentId === 5 ? 'SW' : 'NON_SW',
    profilePhoto: null,
    activeStatus: 'Y',
    ...extra
  };
};

export const people = () =>
  table<Person[]>('people', () => {
    n = 0;
    return [
      /* 1 */ P(
        'hr.admin',
        'Sophea Chan',
        'FEMALE',
        'HR Manager',
        1,
        'HR_ADMIN',
        13,
        { demo: true, platformAdmin: true }
      ),
      /* 2 */ P(
        'manager',
        'Dara Kim',
        'MALE',
        'Engineering Manager',
        2,
        'MANAGER_ADMIN',
        13,
        { demo: true }
      ),
      /* 3 */ P(
        'employee',
        'Vanna Sok',
        'MALE',
        'Software Engineer',
        2,
        'USER',
        2,
        { demo: true }
      ),
      /* 4 */ P(
        'lina.heng',
        'Lina Heng',
        'FEMALE',
        'Frontend Developer',
        2,
        'USER',
        2
      ),
      /* 5 */ P(
        'rithy.meas',
        'Rithy Meas',
        'MALE',
        'Backend Developer',
        2,
        'USER',
        2
      ),
      /* 6 */ P(
        'sreyneang.ouk',
        'Sreyneang Ouk',
        'FEMALE',
        'Mobile Lead',
        5,
        'MANAGER_ADMIN',
        2
      ),
      /* 7 */ P(
        'pisey.long',
        'Pisey Long',
        'FEMALE',
        'Mobile Developer',
        5,
        'USER',
        6
      ),
      /* 8 */ P('visal.ny', 'Visal Ny', 'MALE', 'QA Engineer', 2, 'USER', 2),
      /* 9 */ P(
        'chanthy.prak',
        'Chanthy Prak',
        'FEMALE',
        'Sales Manager',
        3,
        'MANAGER_ADMIN',
        13
      ),
      /* 10 */ P(
        'bora.tep',
        'Bora Tep',
        'MALE',
        'Account Executive',
        3,
        'USER',
        9
      ),
      /* 11 */ P(
        'malis.roeun',
        'Malis Roeun',
        'FEMALE',
        'Marketing Specialist',
        3,
        'USER',
        9
      ),
      /* 12 */ P(
        'kosal.yim',
        'Kosal Yim',
        'MALE',
        'Finance Manager',
        4,
        'MANAGER_ADMIN',
        13
      ),
      /* 13 */ P(
        'ceo',
        'Narith Phan',
        'MALE',
        'Chief Executive Officer',
        1,
        'CEO',
        null,
        { demo: true }
      ),
      /* 14 */ P(
        'sokunthea.mao',
        'Sokunthea Mao',
        'FEMALE',
        'HR Officer',
        1,
        'USER',
        1
      ),
      /* 15 */ P(
        'piseth.ros',
        'Piseth Ros',
        'MALE',
        'Accountant',
        4,
        'USER',
        12
      ),
      // imported without an email or a login (HR adds the email, then creates the login)
      /* 16 */ P(
        'chheang.ratha',
        'Chheang Ratha',
        'MALE',
        'Web Developer',
        6,
        'USER',
        2,
        {
          email: '',
          manager2Id: 13
        }
      ),
      /* 17 */ P(
        'sovannarith.chanmony',
        'Sovannarith Chanmony Rattanakvisal',
        'FEMALE',
        'Senior UI/UX Designer',
        6,
        'USER',
        2,
        {
          email: '',
          khmerName: 'សុវណ្ណារិទ្ធ ចាន់មុន្នី រតនៈវិសាល',
          manager2Id: 13
        }
      ),
      /* 18 */ P(
        'dalin.keo',
        'Dalin Keo',
        'FEMALE',
        'Payroll Officer',
        7,
        'USER',
        12,
        {
          email: ''
        }
      ),
      /* 19 */ P(
        'vuthy.san',
        'Vuthy San',
        'MALE',
        'Mobile Developer',
        5,
        'USER',
        6,
        {
          email: '',
          manager2Id: 2
        }
      ),
      /* 20 */ P(
        'sreypov.lim',
        'Sreypov Lim',
        'FEMALE',
        'Sales Associate',
        3,
        'USER',
        9
      ),
      /* 21 */ P(
        'makara.chea',
        'Makara Chea',
        'MALE',
        'Web Developer',
        6,
        'USER',
        2,
        {
          email: '',
          activeStatus: 'N'
        }
      )
    ];
  });

export const savePeople = () => save('people');
export const saveDepartments = () => save('departments');

export const personById = (id: any) =>
  people().find((p) => p.id === Number(id));
export const personByLogin = (loginId: any) =>
  people().find(
    (p) => p.loginId.toLowerCase() === String(loginId || '').toLowerCase()
  );
export const departmentById = (id: any) =>
  departments().find((d) => d.id === Number(id));

/** The signed-in demo user (falls back to the HR admin so a handler never crashes). */
export const me = (loginId: string | null) =>
  personByLogin(loginId) || people()[0];

export const ROLE_NAMES: Record<BaseRole, string> = {
  USER: 'Employee',
  MANAGER_ADMIN: 'Manager',
  HR_ADMIN: 'HR Admin',
  CEO: 'CEO'
};

const HR_PERMS = [
  'leave.manage',
  'overtime.manage',
  'attendance.manage',
  'leave.policy',
  'overtime.policy',
  'attendance.policy',
  'employees.manage',
  'users.manage',
  'departments.manage',
  'jobs.manage',
  'workflows.manage',
  'roles.manage',
  'holidays.manage',
  'policies.manage',
  'settings.manage'
];
export const PERMISSIONS: Record<BaseRole, string[]> = {
  USER: [],
  MANAGER_ADMIN: ['leave.manage', 'attendance.manage', 'overtime.manage'],
  CEO: ['leave.manage', 'attendance.manage', 'overtime.manage'],
  HR_ADMIN: HR_PERMS
};
export const DATA_SCOPE: Record<BaseRole, string> = {
  USER: 'SELF',
  MANAGER_ADMIN: 'UNIT_TREE',
  CEO: 'COMPANY',
  HR_ADMIN: 'COMPANY'
};

/** People whose requests `approver` may review: everyone for HR/CEO, their reports (any depth) for managers. */
export function reportsOf(approver: Person): Person[] {
  if (approver.baseRole === 'HR_ADMIN' || approver.baseRole === 'CEO')
    return people().filter((p) => p.id !== approver.id);
  if (approver.baseRole !== 'MANAGER_ADMIN') return [];
  const out: Person[] = [];
  const walk = (id: number) =>
    people()
      .filter((p) => p.managerId === id)
      .forEach((p) => {
        out.push(p);
        walk(p.id);
      });
  walk(approver.id);
  return out;
}

// ---------- shapes the backend uses for these objects ----------

export const orgDto = () => ({ ...COMPANY });

export function departmentDto(d: Department | undefined) {
  if (!d) return null;
  return {
    id: d.id,
    name: d.name,
    organization: orgDto(),
    departmentCode: d.departmentCode,
    parentDepartmentCode: d.parentId
      ? departmentById(d.parentId)?.departmentCode ?? null
      : null,
    unitType: d.unitType,
    headUserId: d.headUserId,
    sortOrder: d.sortOrder,
    active: true,
    description: d.description,
    createdAt: '2025-01-06T09:00:00',
    updatedAt: '2025-01-06T09:00:00',
    unitTypeOrDefault: d.unitType,
    activeUnit: true,
    parentId: d.parentId
  };
}

export const WORK_HOUR = {
  id: 1,
  startWorkTime: '08:00',
  endWorkTime: '17:00',
  flexMinutes: 15,
  orgId: ORG_ID,
  workHourSet: {
    id: 1,
    workType: 'FULL_TIME',
    name: 'Office hours',
    orgId: ORG_ID
  }
};

/** Short person object used inside requests, notifications and lists. */
export function personBrief(p: Person | undefined) {
  if (!p) return null;
  const d = departmentById(p.departmentId);
  return {
    id: p.id,
    userId: p.id,
    loginId: p.loginId,
    name: p.fullName,
    fullName: p.fullName,
    email: p.email,
    phone: p.phone,
    position: p.position,
    profilePhoto: p.profilePhoto,
    department: d
      ? { id: d.id, name: d.name, departmentCode: d.departmentCode }
      : null,
    departmentName: d?.name ?? null,
    dvsn_CD: d?.departmentCode ?? null,
    dvsn_NM: d?.name ?? null
  };
}

/** The /summary/logInUser shape. */
export function loginUserDto(p: Person) {
  return {
    id: p.id,
    name: p.fullName,
    fullName: p.fullName,
    hiredDate: p.hiredDate,
    department: departmentDto(departmentById(p.departmentId)),
    email: p.email,
    phone: p.phone,
    position: p.position,
    profilePhoto: p.profilePhoto,
    loginId: p.loginId,
    roles: [p.baseRole],
    default_work_hour: WORK_HOUR,
    codeExpiration: null,
    internalId: p.employeeNo,
    jobType: p.jobType,
    topikLevel: null,
    edu: null,
    khmerName: p.khmerName ?? null,
    koreanName: null,
    gender: p.gender,
    dateOfBirth: p.dateOfBirth,
    employeeNo: p.employeeNo,
    manager: personBrief(personById(p.managerId ?? -1)),
    roleName: ROLE_NAMES[p.baseRole]
  };
}

/** The sign-in / session payload (flat, with Korean-style field names the frontend reads). */
export function sessionDto(p: Person) {
  const d = departmentById(p.departmentId);
  return {
    userId: p.loginId,
    use_intt_id: ORG_ID,
    useInttId: ORG_ID,
    flnm: p.fullName,
    eml: p.email,
    clph_NO: p.phone,
    clph_NTNL_CD: '+855',
    jbcl_NM: p.position,
    prfl_PHTG: p.profilePhoto,
    emp_NO: p.employeeNo,
    dvsn_CD: d?.departmentCode ?? null,
    dvsn_NM: d?.name ?? null,
    mustChangePassword: false,
    platformAdmin: !!p.platformAdmin,
    roleName: ROLE_NAMES[p.baseRole],
    permissions: PERMISSIONS[p.baseRole],
    companyName: COMPANY.name,
    companyCode: COMPANY.code,
    token: mockToken(p.loginId)
  };
}

/** Demo token: not a real JWT, only carries the login id for the mock server. */
export const mockToken = (loginId: string) =>
  `mock.${encodeURIComponent(loginId)}.${Date.now().toString(36)}`;
