// Request forms HR builds (allowance, sport, trip, attendance correction, ...) and the requests sent with them.
// Forms: everyone reads the active ones; HR (settings.manage) manages them. Requests: the sender, its
// approvers (in order) and HR.
import ihttps from '@/lib/api/ihttp';

const auth = () => ({
  headers: { Authorization: `Bearer ${localStorage.getItem('tid')}` }
});

export const FIELD_TYPES = [
  'TEXT',
  'TEXTAREA',
  'NUMBER',
  'AMOUNT',
  'DATE',
  'DATE_RANGE',
  'TIME',
  'SELECT',
  'YES_NO',
  'FILE'
] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

export type FormField = {
  key: string;
  label: string;
  type: FieldType;
  required?: boolean;
  options?: string[];
  currency?: 'USD' | 'KHR';
  help?: string;
  /** attendance correction: date, checkIn, checkOut (only the label can change) */
  fixed?: boolean;
};

export type FormKind = 'CUSTOM' | 'ATTENDANCE_CORRECTION';

export type RequestForm = {
  id: number;
  name: string;
  description?: string | null;
  icon?: string | null;
  color?: string | null;
  kind: FormKind;
  active: boolean;
  sortOrder: number;
  fields: FormField[];
  updatedAt?: string;
};

export type FormValues = Record<string, any>;

export type FormRequestStatus =
  | 'PENDING'
  | 'IN_APPROVAL'
  | 'APPROVED'
  | 'REJECTED'
  | 'CANCELLED';

export type FormRequest = {
  id: number;
  formId: number | null;
  formName: string;
  formKind: FormKind;
  formColor?: string | null;
  fields: FormField[];
  values: FormValues;
  user: {
    id: number;
    fullName: string;
    loginId: string;
    department?: string | null;
    position?: string | null;
  };
  status: FormRequestStatus;
  submittedAt: string;
  decidedAt?: string | null;
  decidedBy?: string | null;
  decisionNote?: string | null;
  appliedNote?: string | null;
  steps: {
    level: number;
    name: string;
    loginId: string;
    decision?: 'APPROVED' | 'REJECTED' | null;
    comment?: string | null;
    decidedAt?: string | null;
  }[];
  mine: boolean;
  canDecide: boolean;
  canCancel: boolean;
};

export type ReviewStatus =
  | 'OPEN'
  | 'APPROVED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'ALL';

// ---------------------------------------------------------------- forms

export const getActiveForms = () =>
  ihttps.get<{ payload: RequestForm[] }>('v1/request-forms', auth());

export const getAllForms = () =>
  ihttps.get<{ payload: RequestForm[] }>('v1/request-forms/all', auth());

export const saveForm = (
  id: number | null,
  body: Partial<Omit<RequestForm, 'id'>>
) =>
  id
    ? ihttps.put<{ payload: RequestForm }>(
        `v1/request-forms/${id}`,
        body,
        auth()
      )
    : ihttps.post<{ payload: RequestForm }>('v1/request-forms', body, auth());

export const deleteForm = (id: number) =>
  ihttps.delete(`v1/request-forms/${id}`, auth());

export const reorderForms = (ids: number[]) =>
  ihttps.put<{ payload: RequestForm[] }>(
    'v1/request-forms/order',
    { ids },
    auth()
  );

// ---------------------------------------------------------------- requests

export const sendRequest = (formId: number, values: FormValues) =>
  ihttps.post<{ payload: FormRequest }>(
    'v1/requests',
    { docId: `form:${formId}`, values },
    auth()
  );

export const getMyFormRequests = () =>
  ihttps.get<{ payload: FormRequest[] }>('v1/requests/mine', {
    ...auth(),
    params: { docId: 'forms' }
  });

export const cancelFormRequest = (id: number) =>
  ihttps.post<{ payload: FormRequest }>(
    `v1/requests/${id}/cancel?docId=forms`,
    null,
    auth()
  );

export const getFormRequestsToReview = (
  status: ReviewStatus,
  formId?: number | null
) =>
  ihttps.get<{ payload: FormRequest[] }>('v1/approvals', {
    ...auth(),
    params: { docId: formId ? `form:${formId}` : 'forms', status }
  });

export const getFormRequest = (id: number) =>
  ihttps.get<{ payload: FormRequest }>(`v1/requests/${id}`, {
    ...auth(),
    params: { docId: 'forms' }
  });

export const decideFormRequest = (
  id: number,
  decision: 'APPROVED' | 'REJECTED',
  comment?: string
) =>
  ihttps.post<{ payload: FormRequest }>(
    `v1/approvals/${id}/decide`,
    { docId: 'forms', decision, comment },
    auth()
  );

export const decideFormRequests = (
  ids: number[],
  decision: 'APPROVED' | 'REJECTED',
  comment?: string
) =>
  ihttps.post<{
    payload: { ok: number; failed: { id: number; error: string }[] };
  }>('v1/approvals/decide', { docId: 'forms', ids, decision, comment }, auth());
