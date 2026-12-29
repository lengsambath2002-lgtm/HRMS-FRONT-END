import 'server-only';
import type { Db } from '../db';
import type { Principal } from '../auth';

/**
 * The contract between the request engine (lib/server/requests/engine.ts, routes /v1/requests, /v1/approvals,
 * /v1/request-forms) and each built-in document kind (lib/server/requests/kinds/<kind>.ts).
 * See docs/REQUESTS_DESIGN.md. Changing this file means telling every kind's owner.
 */

export type FormKind =
  | 'LEAVE'
  | 'OVERTIME'
  | 'ATTENDANCE_CORRECTION'
  | 'CUSTOM';
export type WorkflowType = 'LEAVE' | 'OVERTIME' | 'ATTENDANCE' | 'HR_REQUEST';
export type RequestStatus =
  | 'PENDING'
  | 'IN_APPROVAL'
  | 'APPROVED'
  | 'REJECTED'
  | 'CANCELLED';

/** One field of a form (request_form.fields_json is FormField[]). */
export interface FormField {
  key: string;
  label: string;
  /** text | textarea | number | money | date | time | datetime | select | multiselect | checkbox | file | user | daterange */
  type: string;
  required?: boolean;
  options?: { value: string; label: string }[];
  currency?: string;
  help?: string;
  /** set by the kind for its own fields: HR may relabel them but not remove or retype them */
  system?: boolean;
}

/** Typed columns of form_request a kind fills from the submitted values (all optional). */
export interface TypedValues {
  leaveTypeId?: string | null;
  startDate?: string | null; // yyyy-MM-dd
  endDate?: string | null;
  startShift?: number | null; // 0 | 1
  endShift?: number | null;
  days?: number | null;
  startTime?: string | null; // HH:mm:ss
  endTime?: string | null;
  minutes?: number | null;
  overtimeType?: 'WEEK_DAY' | 'WEEKEND' | 'HOLIDAY' | null;
  file?: string | null;
}

/** A form_request row as the engine hands it to a kind (camelCase columns). */
export interface RequestRow extends TypedValues {
  id: number;
  orgId: string;
  formId: number | null;
  formKind: FormKind;
  formName: string;
  userId: number;
  status: RequestStatus;
  values: Record<string, unknown>; // parsed values_json
  submittedAt: string;
  decidedAt: string | null;
}

export interface KindContext {
  /** who acts (the sender on submit/validate; the approver or HR on decide/edit) */
  user: Principal;
  /** the employee the request is for (users.id) */
  employeeId: number;
  db: Db;
}

export interface RequestKind {
  kind: Exclude<FormKind, 'CUSTOM'> | 'CUSTOM';
  /** default form HR gets for this kind (name, icon, color, workflow) */
  defaults: {
    name: string;
    icon?: string;
    color?: string;
    workflowType: WorkflowType;
  };
  /** the kind's own fields, with options filled for this company (e.g. its leave types). */
  systemFields(orgId: string, db: Db): Promise<FormField[]>;
  /**
   * Checks the submitted values (same rules and messages as the Spring service, throw ApiError) and returns the
   * typed columns to store. `existingId` is set when HR edits a request (exclude it from overlap/balance checks).
   */
  validate(
    ctx: KindContext,
    values: Record<string, unknown>,
    existingId?: number
  ): Promise<TypedValues>;
  /** inside the engine's transaction, after the final approval (e.g. apply an attendance correction) */
  onApproved?(ctx: KindContext, req: RequestRow): Promise<void>;
  /** after a cancel or reject, or when HR edits/reopens an approved request (undo onApproved) */
  onWithdrawn?(ctx: KindContext, req: RequestRow): Promise<void>;
  /** short text for lists and notifications, e.g. "Annual leave · 2026-12-28 – 2026-12-29 (2 days)" */
  summary(req: RequestRow): string;
}
