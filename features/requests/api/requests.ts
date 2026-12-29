// The one Request / Approve API (docs/REQUESTS_DESIGN.md): leave, overtime, attendance corrections and HR's
// own forms are all requests. Request = what I send (/v1/requests), Approve = what I decide (/v1/approvals).
import ihttps from '@/lib/api/ihttp';
import type {
  FormField,
  FormKind,
  FormValues,
  RequestForm
} from '@/features/requests/api/forms';

const auth = () => ({
  headers: { Authorization: `Bearer ${localStorage.getItem('tid')}` }
});

export type RequestStatus =
  | 'PENDING'
  | 'IN_APPROVAL'
  | 'APPROVED'
  | 'REJECTED'
  | 'CANCELLED';

/** docId filter of the lists: one kind, every HR form ('forms'), or one form ('form:<id>'). */
export type DocFilter = 'leave' | 'overtime' | 'forms' | `form:${number}` | '';

export type Person = {
  id: number;
  loginId?: string | null;
  fullName?: string | null;
  position?: string | null;
  department?: string | null;
  profilePhoto?: string | null;
};

export type RequestStep = {
  level: number;
  approver: {
    id: number;
    fullName: string | null;
    loginId: string | null;
    profilePhoto?: string | null;
  };
  decision: 'APPROVED' | 'REJECTED' | null;
  comment: string | null;
  decidedAt: string | null;
  actedBy: { id: number; fullName: string | null } | null;
};

export type RequestEvent = {
  id: number;
  at: string;
  action:
    | 'SUBMITTED'
    | 'APPROVED'
    | 'REJECTED'
    | 'CANCELLED'
    | 'EDITED'
    | 'REOPENED';
  actor: { id: number; fullName: string | null } | null;
  previousStatus: RequestStatus | null;
  currentStatus: RequestStatus | null;
  previousValues: Record<string, any> | null;
  currentValues: Record<string, any> | null;
  reason: string | null;
};

/** One request in a list (mine or approvals). */
export type RequestItem = {
  id: number;
  docId: string;
  formId: number | null;
  kind: FormKind;
  formName: string;
  formColor: string | null;
  workflowType?: string | null;
  status: RequestStatus;
  submittedAt: string;
  decidedAt: string | null;
  decidedBy: string | null;
  decisionNote: string | null;
  appliedNote: string | null;
  employee: Person;
  summary: string | null;
  // typed values (null when the kind has none)
  leaveTypeId: string | null;
  leaveTypeName: string | null;
  startDate: string | null;
  endDate: string | null;
  startShift: number | null;
  endShift: number | null;
  days: number | null;
  startTime: string | null;
  endTime: string | null;
  minutes: number | null;
  overtimeType: string | null;
  file: string | null;
  values: FormValues;
  fields: FormField[];
  currentLevel: number | null;
  waitingForHr: boolean;
  steps: RequestStep[];
  myStep: { level: number; canDecide: boolean } | null;
  mine: boolean;
  canDecide: boolean;
  canCancel: boolean;
};

/** One request with its people in copy and its history (detail, and the answer of every action). */
export type RequestDetail = RequestItem & {
  cc: Person[];
  events: RequestEvent[];
  canEdit: boolean;
  canReopen: boolean;
  legacySource: string | null;
  legacyId: number | null;
};

export type StatusCounts = Record<
  RequestStatus | 'OPEN' | 'DONE' | 'ALL',
  number
>;

export type Pagination = {
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
};

export type RequestPage = {
  items: RequestItem[];
  counts: StatusCounts;
  pagination?: Pagination;
};

export type ListStatus =
  | 'OPEN'
  | 'DONE'
  | 'ALL'
  | 'PENDING'
  | 'IN_APPROVAL'
  | 'APPROVED'
  | 'REJECTED'
  | 'CANCELLED';

export type ListParams = {
  docId?: DocFilter;
  status?: ListStatus;
  startDate?: string;
  endDate?: string;
  page?: number;
  size?: number;
  sortDirection?: 'ASC' | 'DESC';
};

export type Doc = {
  docId: string;
  formId: number;
  kind: FormKind;
  name: string;
  alias: 'leave' | 'overtime' | null;
  form: RequestForm;
};

export type ApprovalCountsReply = {
  open: number;
  byKind: Partial<Record<FormKind, number>>;
};

export type DecideManyReply = {
  ok: number[];
  okCount: number;
  failed: { id: number; message: string; error?: string }[];
};

export type Decision = 'APPROVED' | 'REJECTED';

const clean = (p: Record<string, any>) =>
  Object.fromEntries(
    Object.entries(p).filter(
      ([, v]) => v !== undefined && v !== null && v !== ''
    )
  );

const toPage = (data: any): RequestPage => ({
  items: data?.payload?.items ?? [],
  counts: data?.payload?.counts ?? ({} as StatusCounts),
  pagination: data?.pagination
});

// ---------------------------------------------------------------- Request (what I send)

/** The forms I can send (leave and overtime included). */
export const getDocs = () => ihttps.get<{ payload: Doc[] }>('v1/docs', auth());

/**
 * Send a request. docId: 'leave' / 'overtime' (the company's built-in forms) or 'form:<id>'.
 * values: the form's fields by key, plus approverLoginId / referrerLoginIds for leave and overtime.
 */
export const sendRequest = (docId: string, values: FormValues) =>
  ihttps.post<{ payload: RequestDetail; message?: string }>(
    'v1/requests',
    { docId, values },
    auth()
  );

export const getMyRequests = async (p: ListParams = {}) =>
  toPage(
    (
      await ihttps.get('v1/requests/mine', {
        ...auth(),
        params: clean({ size: 500, ...p })
      })
    ).data
  );

export const getRequest = (id: number) =>
  ihttps.get<{ payload: RequestDetail }>(`v1/requests/${id}`, auth());

export const cancelRequest = (id: number) =>
  ihttps.post<{ payload: RequestDetail }>(
    `v1/requests/${id}/cancel`,
    null,
    auth()
  );

/** Approved and open leave for calendars (team = my department and my part of the org). */
export type CalendarLeave = {
  id: number;
  status: RequestStatus;
  employee: Person;
  leaveTypeId: string | null;
  leaveTypeName: string | null;
  startDate: string;
  endDate: string;
  startShift: number | null;
  endShift: number | null;
  days: number | null;
  formColor: string | null;
  summary: string | null;
};
export const getLeaveCalendar = (p: {
  from: string;
  to: string;
  scope?: 'team' | 'company';
  includePending?: boolean;
}) =>
  ihttps.get<{ payload: CalendarLeave[] }>('v1/requests/calendar', {
    ...auth(),
    params: clean({
      from: p.from,
      to: p.to,
      scope: p.scope,
      includePending: p.includePending === false ? 'false' : undefined
    })
  });

// ---------------------------------------------------------------- Approve (what I decide)

export const getApprovals = async (
  p: ListParams & { scope?: 'mine' | 'company'; dvsn_CD?: string } = {}
) =>
  toPage(
    (
      await ihttps.get('v1/approvals', {
        ...auth(),
        params: clean({ size: 500, ...p })
      })
    ).data
  );

/** Open requests waiting for my decision, per kind (badges). */
export const getApprovalCounts = () =>
  ihttps.get<{ payload: ApprovalCountsReply }>('v1/approvals/counts', auth());

export const decideRequest = (
  id: number,
  decision: Decision,
  comment?: string
) =>
  ihttps.post<{ payload: RequestDetail }>(
    `v1/approvals/${id}/decide`,
    { decision, comment: comment || undefined },
    auth()
  );

/** Approve / reject many: each request on its own, so some may fail (see `failed`). */
export const decideRequests = (
  ids: number[],
  decision: Decision,
  comment?: string
) =>
  ihttps.post<{ payload: DecideManyReply }>(
    'v1/approvals/decide',
    { ids, decision, comment: comment || undefined },
    auth()
  );

/** HR: change a request's values (merged over the stored ones and checked again). */
export const editRequest = (id: number, values: FormValues, reason?: string) =>
  ihttps.put<{ payload: RequestDetail }>(
    `v1/approvals/${id}`,
    { values, reason: reason || undefined },
    auth()
  );

/** HR: an approved or rejected request goes back to its approvers. */
export const reopenRequest = (id: number, reason?: string) =>
  ihttps.post<{ payload: RequestDetail }>(
    `v1/approvals/${id}/reopen`,
    reason ? { reason } : {},
    auth()
  );

/** HR: delete a request with its approvals and history. */
export const deleteRequest = (id: number) =>
  ihttps.delete<{ message?: string }>(`v1/approvals/${id}`, auth());
