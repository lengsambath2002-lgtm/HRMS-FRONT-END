// The company's job types and their overtime rules (replaces the fixed SW / Non-SW).
import ihttps from '@/lib/api/ihttp';
import { invalidateShared, sharedRequest } from '@/lib/sharedRequest';

/** Any change to job types: the next list is fetched again. */
const changed = <T>(p: Promise<T>) =>
  p.finally(() => invalidateShared('jobTypes'));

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

// Several parts of a page ask for the list at once; they share one request.
export const listJobTypes = () =>
  sharedRequest('jobTypes', () => ihttps.get('/v1/job-types'), 3_000);
export const saveJobType = (t: {
  id?: number;
  name: string;
  monthlyLimitHours: number;
  weekendMaxHours: number;
  isDefault?: boolean;
  applyToCurrent?: boolean;
}) =>
  changed(
    t.id
      ? ihttps.put(`/v1/job-types/${t.id}`, t)
      : ihttps.post('/v1/job-types', t)
  );
export const makeDefaultJobType = (id: number) =>
  changed(ihttps.put(`/v1/job-types/${id}/default`, {}));
export const deleteJobType = (id: number) =>
  changed(ihttps.delete(`/v1/job-types/${id}`));
export const jobTypePeople = () => ihttps.get('/v1/job-types/people');
export const assignJobType = (code: string, userIds: number[]) =>
  changed(ihttps.put('/v1/job-types/assign', { code, userIds }));
