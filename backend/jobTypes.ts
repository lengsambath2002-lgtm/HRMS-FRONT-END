// The company's job types and their overtime rules (replaces the fixed SW / Non-SW).
import ihttps from './ihttp';

export type JobType = {
  id: number;
  code: string;
  name: string;
  monthlyLimitHours: number;
  weekendMaxHours: number;
  isDefault: boolean;
  people: number;
};
export type JobTypePerson = {
  id: number;
  name: string;
  loginId: string;
  photo?: string | null;
  position?: string | null;
  unitName?: string | null;
  unitCode?: string | null;
  jobType: string;
};

export const listJobTypes = () => ihttps.get('/v1/job-types');
export const saveJobType = (t: {
  id?: number;
  name: string;
  monthlyLimitHours: number;
  weekendMaxHours: number;
  isDefault?: boolean;
  applyToCurrent?: boolean;
}) =>
  t.id
    ? ihttps.put(`/v1/job-types/${t.id}`, t)
    : ihttps.post('/v1/job-types', t);
export const makeDefaultJobType = (id: number) =>
  ihttps.put(`/v1/job-types/${id}/default`, {});
export const deleteJobType = (id: number) =>
  ihttps.delete(`/v1/job-types/${id}`);
export const jobTypePeople = () => ihttps.get('/v1/job-types/people');
export const assignJobType = (code: string, userIds: number[]) =>
  ihttps.put('/v1/job-types/assign', { code, userIds });
