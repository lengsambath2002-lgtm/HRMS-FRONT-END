import ihttps from '@/lib/api/ihttp';

export type RuleArea = 'leave' | 'overtime' | 'attendance';
export type AreaRules = Record<string, number> & {
  notes?: string;
  updatedAt?: string | null;
  updatedBy?: string | null;
};
export type CompanyRules = {
  leave: AreaRules;
  overtime: AreaRules;
  attendance: AreaRules;
  limits: Record<string, { default: number; min: number; max: number }>;
  canManage: Record<RuleArea, boolean>;
};

export const getRules = () => ihttps.get('v1/rules');

/** What GET /v1/rules?include=context adds; each part is null when the caller may not read it. */
export type RulesContext = {
  /** = GET /admin/leave-types (leave.policy) */
  leaveTypes: any[] | null;
  /** year / started / validFrom / validUntil of this year's leave balances (leave.policy) */
  leavePeriod: {
    year: number;
    started: boolean;
    validFrom: string | null;
    validUntil: string | null;
  } | null;
  /** = GET /v1/job-types (overtime.policy) */
  jobTypes: any[] | null;
  /** = GET /v1/schedules (attendance.policy) */
  schedules: { schedules?: any[] } | null;
  /** = GET /v1/checkin/setup (attendance.policy) */
  checkIn: { methods?: string[]; locations?: any[] } | null;
};

/** The rules plus the settings each section quotes, in one call. */
export const getRulesWithContext = () =>
  ihttps.get<{ payload: CompanyRules & { context: RulesContext | null } }>(
    'v1/rules',
    { params: { include: 'context' } }
  );
export const saveRules = (
  area: RuleArea,
  body: Record<string, number | string>
) => ihttps.put(`v1/rules/${area}`, body);

/** Send the check-in / check-out reminders that are due now (attendance.policy). Payload: { sent }. */
export const runAttendanceReminders = () =>
  ihttps.post('v1/rules/attendance/reminders/run');
