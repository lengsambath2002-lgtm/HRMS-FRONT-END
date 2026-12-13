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
export const saveRules = (
  area: RuleArea,
  body: Record<string, number | string>
) => ihttps.put(`v1/rules/${area}`, body);
