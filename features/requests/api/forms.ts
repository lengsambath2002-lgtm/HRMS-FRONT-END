// Request forms HR builds in Settings: leave, overtime and attendance correction (built in) and HR's own forms
// (allowance, sport, trip, ...). Everyone reads the active ones; HR (settings.manage) manages them.
// The requests sent with them: features/requests/api/requests.ts.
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

/** A choice of a SELECT field: HR fields have plain strings, built-in (system) fields {value, label}. */
export type FieldOption = string | { value: string; label: string };

export type FormField = {
  key: string;
  label: string;
  type: FieldType;
  required?: boolean;
  options?: FieldOption[];
  currency?: 'USD' | 'KHR';
  help?: string;
  /** a built-in form's own field (leave type, dates, ...): only its label and hint can change */
  system?: boolean;
  fixed?: boolean;
};

export const optionValue = (o: FieldOption) =>
  typeof o === 'string' ? o : String(o.value);
export const optionLabel = (o: FieldOption) =>
  typeof o === 'string' ? o : o.label;

/** LEAVE, OVERTIME and ATTENDANCE_CORRECTION are built in (one per company); CUSTOM = HR's own forms. */
export type FormKind =
  | 'LEAVE'
  | 'OVERTIME'
  | 'ATTENDANCE_CORRECTION'
  | 'CUSTOM';

export type WorkflowType = 'LEAVE' | 'OVERTIME' | 'ATTENDANCE' | 'HR_REQUEST';

export type RequestForm = {
  id: number;
  docId?: string;
  name: string;
  description?: string | null;
  icon?: string | null;
  color?: string | null;
  kind: FormKind;
  /** built in: cannot be deleted, its system fields cannot be removed or retyped */
  isSystem?: boolean;
  workflowType?: WorkflowType;
  active: boolean;
  sortOrder: number;
  fields: FormField[];
  updatedAt?: string;
};

export type FormValues = Record<string, any>;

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
