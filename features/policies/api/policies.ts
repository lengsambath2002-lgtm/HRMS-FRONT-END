import ihttps from '@/lib/api/ihttp';

/** A company policy document; content is Markdown. */
export type Policy = {
  id: number;
  title: string;
  category: string | null;
  summary: string | null;
  content: string;
  status: 'DRAFT' | 'PUBLISHED';
  effectiveDate: string | null;
  version: number;
  publishedAt: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
};
export type PolicyDraft = Pick<
  Policy,
  'title' | 'category' | 'summary' | 'content' | 'effectiveDate' | 'status'
> & { id?: number };

export const listPolicies = () => ihttps.get('v1/policies');
export const savePolicy = (p: PolicyDraft) =>
  p.id ? ihttps.put(`v1/policies/${p.id}`, p) : ihttps.post('v1/policies', p);
export const deletePolicy = (id: number) => ihttps.delete(`v1/policies/${id}`);
