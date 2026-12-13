// Organization structure: units, people, heads, chart, jobs, assignments, reporting, workflows.
import ihttps from '@/lib/api/ihttp';

const auth = () => ({
  headers: { Authorization: `Bearer ${localStorage.getItem('tid')}` }
});

/** The payload of an ApiResponse. */
export const data = <T>(res: any): T => res?.data?.payload as T;

// ------------------------------------------------------------------ types

export type UnitType =
  | 'GROUP'
  | 'COMPANY'
  | 'SUBSIDIARY'
  | 'BRANCH'
  | 'BUSINESS_UNIT'
  | 'DIVISION'
  | 'DEPARTMENT'
  | 'SECTION'
  | 'TEAM';

export type UnitTypeInfo = { key: UnitType; label: string; rank: number };

export type PersonRef = {
  id: number;
  name: string;
  position: string;
  photo: string;
};

export type OrgUnit = {
  id: number;
  name: string;
  code: string;
  type: UnitType;
  typeLabel: string;
  parentId: number | null;
  sortOrder: number;
  active: boolean;
  description?: string | null;
  headUserId: number | null;
  head: PersonRef | null;
  memberCount: number;
  totalCount: number;
  childCount: number;
  positionCount: number;
  vacancyCount: number;
  path: string;
};

export type OrgTree = {
  company: { id: string; name: string; code: string };
  units: OrgUnit[];
  unassignedCount: number;
  employeeCount: number;
};

export type Person = {
  id: number;
  loginId: string;
  name: string;
  position?: string | null;
  email?: string | null;
  photo?: string | null;
  unitId: number | null;
  unitName?: string | null;
  unitPath?: string | null;
  isHead?: boolean;
};

export type ChartNode = OrgUnit & { members?: Person[]; children: ChartNode[] };

export type JobLevel = {
  id: number;
  code: string;
  name: string;
  rank: number;
  managerial: boolean;
  active: boolean;
};

export type CareerGrade = {
  id: number;
  code: string;
  name: string;
  track: 'MANAGEMENT' | 'INDIVIDUAL';
  rank: number;
  active: boolean;
};

export type Position = {
  id: number;
  code: string;
  title: string;
  unitId: number | null;
  unitName?: string | null;
  unitPath?: string | null;
  jobLevelId: number | null;
  jobLevelName?: string | null;
  careerGradeId: number | null;
  careerGradeName?: string | null;
  reportsToPositionId: number | null;
  reportsToTitle?: string | null;
  headcount: number;
  filled: number;
  vacancies: number;
  holderIds: number[];
  description?: string | null;
  active: boolean;
};

export type Assignment = {
  id: number;
  userId: number;
  userName?: string;
  primary: boolean;
  changeType: string | null;
  startDate: string;
  endDate: string | null;
  unitId: number | null;
  unitName?: string | null;
  unitPath?: string | null;
  branchName?: string | null;
  departmentName?: string | null;
  teamName?: string | null;
  positionId: number | null;
  positionTitle?: string | null;
  jobLevelId: number | null;
  jobLevelName?: string | null;
  careerGradeId: number | null;
  careerGradeName?: string | null;
  reportingManagerId: number | null;
  reportingManagerName?: string | null;
  employmentType: string | null;
  reason?: string | null;
  createdBy?: string | null;
  createdAt?: string | null;
};

export type AssignmentHistory = {
  user: { id: number; name: string; loginId: string };
  current: Assignment[];
  history: Assignment[];
};

export type ReportNode = Person & { reports: ReportNode[] };

export type ChangeLog = {
  id: number;
  entityType: string;
  entityId: number | null;
  action: string;
  detail: string | null;
  actorUserId: number | null;
  createdAt: string;
};

export type OrgSummary = {
  employees: number;
  unassigned: number;
  withoutManager: number;
  units: number;
  unitsWithoutHead: number;
  unitsByType: Record<string, number>;
  positions: number;
  plannedHeadcount: number;
  vacancies: number;
  recentChanges: ChangeLog[];
};

export type ApproverType =
  | 'REPORTING_MANAGER'
  | 'UNIT_HEAD'
  | 'PARENT_UNIT_HEAD'
  | 'UNIT_TYPE_HEAD'
  | 'HR_ADMIN'
  | 'SPECIFIC_USER';

export type WorkflowStep = {
  level?: number;
  approverType: ApproverType;
  approverUserId?: number | null;
  approverName?: string | null;
  unitType?: string | null;
};

export type Workflow = {
  id: number;
  name: string;
  requestType: string;
  unitId: number | null;
  unitPath?: string | null;
  active: boolean;
  steps: WorkflowStep[];
};

export type Delegation = {
  id: number;
  delegatorId: number;
  delegatorName?: string;
  delegateId: number;
  delegateName?: string;
  startDate: string;
  endDate: string;
  requestType: string | null;
  reason?: string | null;
  active: boolean;
  inEffect: boolean;
};

// ------------------------------------------------------------------ labels

export const UNIT_TYPES: { key: UnitType; label: string }[] = [
  { key: 'GROUP', label: 'Group' },
  { key: 'COMPANY', label: 'Company' },
  { key: 'SUBSIDIARY', label: 'Subsidiary' },
  { key: 'BRANCH', label: 'Branch' },
  { key: 'BUSINESS_UNIT', label: 'Business Unit' },
  { key: 'DIVISION', label: 'Division' },
  { key: 'DEPARTMENT', label: 'Department' },
  { key: 'SECTION', label: 'Section' },
  { key: 'TEAM', label: 'Team' }
];

export const UNIT_RANK: Record<UnitType, number> = UNIT_TYPES.reduce(
  (m, t, i) => ({ ...m, [t.key]: i }),
  {} as Record<UnitType, number>
);

/** A unit type may sit under a parent of the same or a broader type (Team under Department, not the reverse). */
export const mayBeUnder = (
  type: UnitType,
  parent: UnitType | null | undefined
) => !parent || UNIT_RANK[type] >= UNIT_RANK[parent];

export const UNIT_COLORS: Record<UnitType, string> = {
  GROUP: 'bg-violet-100 text-violet-700',
  COMPANY: 'bg-indigo-100 text-indigo-700',
  SUBSIDIARY: 'bg-blue-100 text-blue-700',
  BRANCH: 'bg-sky-100 text-sky-700',
  BUSINESS_UNIT: 'bg-cyan-100 text-cyan-700',
  DIVISION: 'bg-teal-100 text-teal-700',
  DEPARTMENT: 'bg-emerald-100 text-emerald-700',
  SECTION: 'bg-amber-100 text-amber-700',
  TEAM: 'bg-orange-100 text-orange-700'
};

export const UNIT_ACCENT: Record<UnitType, string> = {
  GROUP: '#7C3AED',
  COMPANY: '#4F46E5',
  SUBSIDIARY: '#2563EB',
  BRANCH: '#0284C7',
  BUSINESS_UNIT: '#0891B2',
  DIVISION: '#0D9488',
  DEPARTMENT: '#059669',
  SECTION: '#D97706',
  TEAM: '#EA580C'
};

export const EMPLOYMENT_TYPES = [
  'FULL_TIME',
  'PART_TIME',
  'CONTRACT',
  'INTERN',
  'TEMPORARY'
];

export const CHANGE_TYPES = [
  'HIRE',
  'TRANSFER',
  'PROMOTION',
  'DEMOTION',
  'REASSIGNMENT',
  'ADDITIONAL',
  'UPDATE'
];

export const REQUEST_TYPES = ['LEAVE', 'OVERTIME', 'ATTENDANCE', 'HR_REQUEST'];

export const APPROVER_TYPES: {
  key: ApproverType;
  label: string;
  help: string;
}[] = [
  {
    key: 'REPORTING_MANAGER',
    label: 'Reporting manager',
    help: 'The person the employee reports to'
  },
  {
    key: 'UNIT_HEAD',
    label: 'Head of own unit',
    help: 'The nearest head above the employee'
  },
  {
    key: 'PARENT_UNIT_HEAD',
    label: 'Head of the unit above',
    help: 'One level higher'
  },
  {
    key: 'UNIT_TYPE_HEAD',
    label: 'Head of a unit type',
    help: 'e.g. the Branch or Division head'
  },
  { key: 'HR_ADMIN', label: 'HR admin', help: 'An HR admin of the company' },
  {
    key: 'SPECIFIC_USER',
    label: 'A specific person',
    help: 'Always the same person'
  }
];

export const pretty = (s?: string | null) =>
  !s ? '' : s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, ' ');

export const initials = (name?: string | null) =>
  (name || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');

// ------------------------------------------------------------------ API

export const orgSummary = () => ihttps.get('admin/org/summary', auth());
export const myOrgScope = () => ihttps.get('admin/org/my-scope', auth());

export const orgTree = () => ihttps.get('admin/org/units', auth());
export const createUnit = (body: Record<string, any>) =>
  ihttps.post('admin/org/units', body, auth());
export const updateUnit = (id: number, body: Record<string, any>) =>
  ihttps.put(`admin/org/units/${id}`, body, auth());
export const moveUnit = (id: number, parentId: number | null, index?: number) =>
  ihttps.put(`admin/org/units/${id}/move`, { parentId, index }, auth());
export const deleteUnit = (id: number) =>
  ihttps.delete(`admin/org/units/${id}`, auth());
export const setUnitHead = (id: number, userId: number | null) =>
  ihttps.put(`admin/org/units/${id}/head`, { userId }, auth());
export const unitMembers = (id: number, includeSubUnits = false) =>
  ihttps.get(
    `admin/org/units/${id}/members?includeSubUnits=${includeSubUnits}`,
    auth()
  );
export const addUnitMembers = (
  id: number,
  userIds: number[],
  effectiveDate?: string,
  reason?: string
) =>
  ihttps.post(
    `admin/org/units/${id}/members`,
    { userIds, effectiveDate, reason },
    auth()
  );
export const unassignedPeople = () =>
  ihttps.get('admin/org/unassigned', auth());
export const orgPeople = (q?: string) =>
  ihttps.get(
    `admin/org/people${q ? `?q=${encodeURIComponent(q)}` : ''}`,
    auth()
  );
export const orgChart = (withMembers = false) =>
  ihttps.get(`admin/org/chart?withMembers=${withMembers}`, auth());

export const listJobLevels = () => ihttps.get('admin/org/job-levels', auth());
export const saveJobLevel = (id: number | null, body: Record<string, any>) =>
  id
    ? ihttps.put(`admin/org/job-levels/${id}`, body, auth())
    : ihttps.post('admin/org/job-levels', body, auth());
export const orderJobLevels = (ids: number[]) =>
  ihttps.put('admin/org/job-levels/order', ids, auth());
export const deleteJobLevel = (id: number) =>
  ihttps.delete(`admin/org/job-levels/${id}`, auth());

export const listCareerGrades = () =>
  ihttps.get('admin/org/career-grades', auth());
export const saveCareerGrade = (
  id: number | null,
  body: Record<string, any>
) =>
  id
    ? ihttps.put(`admin/org/career-grades/${id}`, body, auth())
    : ihttps.post('admin/org/career-grades', body, auth());
export const deleteCareerGrade = (id: number) =>
  ihttps.delete(`admin/org/career-grades/${id}`, auth());

export const listPositions = (unitId?: number) =>
  ihttps.get(`admin/org/positions${unitId ? `?unitId=${unitId}` : ''}`, auth());
export const savePosition = (id: number | null, body: Record<string, any>) =>
  id
    ? ihttps.put(`admin/org/positions/${id}`, body, auth())
    : ihttps.post('admin/org/positions', body, auth());
export const deletePosition = (id: number) =>
  ihttps.delete(`admin/org/positions/${id}`, auth());

export const assignmentHistory = (userId: number) =>
  ihttps.get(`admin/org/employees/${userId}/assignments`, auth());
export const changeAssignment = (userId: number, body: Record<string, any>) =>
  ihttps.post(`admin/org/employees/${userId}/assignments`, body, auth());
export const endAssignment = (id: number, endDate?: string) =>
  ihttps.put(`admin/org/assignments/${id}/end`, { endDate }, auth());
export const recentAssignments = (limit = 20) =>
  ihttps.get(`admin/org/assignments/recent?limit=${limit}`, auth());

export const reportingTree = () => ihttps.get('admin/org/reporting', auth());
export const reportingFor = (userId: number) =>
  ihttps.get(`admin/org/reporting/${userId}`, auth());

export const listWorkflows = () => ihttps.get('admin/org/workflows', auth());
export const saveWorkflow = (id: number | null, body: Record<string, any>) =>
  id
    ? ihttps.put(`admin/org/workflows/${id}`, body, auth())
    : ihttps.post('admin/org/workflows', body, auth());
export const deleteWorkflow = (id: number) =>
  ihttps.delete(`admin/org/workflows/${id}`, auth());
export const previewWorkflow = (userId: number, requestType: string) =>
  ihttps.get(
    `admin/org/workflows/preview?userId=${userId}&requestType=${requestType}`,
    auth()
  );

export const listDelegations = () =>
  ihttps.get('admin/org/delegations', auth());
export const saveDelegation = (id: number | null, body: Record<string, any>) =>
  id
    ? ihttps.put(`admin/org/delegations/${id}`, body, auth())
    : ihttps.post('admin/org/delegations', body, auth());
export const deleteDelegation = (id: number) =>
  ihttps.delete(`admin/org/delegations/${id}`, auth());
