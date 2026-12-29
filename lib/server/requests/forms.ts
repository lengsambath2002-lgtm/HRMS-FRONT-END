import 'server-only';
import { sql, type Db } from '../db';
import { badRequest, conflict, notFound } from '../http';
import { nowLocal } from '../time';
import type { Principal } from '../auth';
import { requirePermission } from '../core/role-service';
import type { FormField, FormKind, WorkflowType } from './kinds';
import { BUILT_IN_KINDS, isBuiltInKind, kindOf } from './registry';
import {
  cleanFields,
  mergeFields,
  parseFields,
  str,
  type StoredField
} from './fields';

/**
 * Port of RequestFormService (+ the built-in forms of the unified request system, docs/REQUESTS_DESIGN.md).
 * Everyone reads the active forms; HR (settings.manage) creates, edits, orders and deletes them. LEAVE,
 * OVERTIME and ATTENDANCE_CORRECTION are built in (is_system, one per company, created on first use): HR may
 * rename, recolour, reorder, turn off, relabel their system fields and add fields; not delete them.
 */

const COLOR = /^#[0-9A-Fa-f]{6}$/;
const ICON = /^[a-z0-9-]{1,40}$/;
export const WORKFLOW_TYPES: WorkflowType[] = [
  'LEAVE',
  'OVERTIME',
  'ATTENDANCE',
  'HR_REQUEST'
];
const SETTINGS = 'settings.manage';

export interface FormRow {
  id: number;
  orgId: string;
  name: string;
  description: string | null;
  icon: string | null;
  color: string | null;
  kind: FormKind;
  fieldsJson: string;
  active: boolean;
  sortOrder: number;
  createdAt: string | null;
  updatedAt: string | null;
  isSystem: boolean;
  workflowType: WorkflowType;
}

const FORM_COLS = (db: Db) =>
  db`id, org_id, name, description, icon, color, kind, fields_json, active, sort_order, created_at, updated_at, is_system, workflow_type`;

// ------------------------------------------------------------------ built-in forms

const ensured = new Set<string>();

/**
 * The company's LEAVE, OVERTIME and ATTENDANCE_CORRECTION forms, created when missing (fields_json "[]": the
 * kind's system fields are merged in when read). An attendance correction form made before the unified system
 * becomes the built-in one. Memoized per company per server instance.
 */
export async function ensureBuiltInForms(
  orgId: string,
  db: Db = sql
): Promise<void> {
  if (ensured.has(orgId) && db === sql) return;
  const now = nowLocal();
  for (let i = 0; i < BUILT_IN_KINDS.length; i++) {
    const kind = BUILT_IN_KINDS[i];
    const d = kindOf(kind).defaults;
    await db`
      insert into request_form (org_id, name, icon, color, kind, fields_json, active, sort_order, created_at, updated_at,
                                is_system, workflow_type)
      values (${orgId}, ${d.name}, ${d.icon ?? null}, ${
        d.color ?? null
      }, ${kind}, '[]', true, ${i - BUILT_IN_KINDS.length},
              ${now}, ${now}, true, ${d.workflowType})
      on conflict (org_id, kind) where kind in ('LEAVE', 'OVERTIME', 'ATTENDANCE_CORRECTION') do nothing`;
  }
  await db`
    update request_form set is_system = true, workflow_type = 'ATTENDANCE'
    where org_id = ${orgId} and kind = 'ATTENDANCE_CORRECTION' and not is_system`;
  if (db === sql) ensured.add(orgId);
}

/** Per call cache of each kind's system fields for one company (they query leave types etc.). */
export function systemFieldsLoader(orgId: string, db: Db = sql) {
  const cache = new Map<string, Promise<FormField[]>>();
  return (kind: string): Promise<FormField[]> => {
    if (!isBuiltInKind(kind)) return Promise.resolve([]);
    let p = cache.get(kind);
    if (!p) {
      p = kindOf(kind).systemFields(orgId, db);
      cache.set(kind, p);
    }
    return p;
  };
}

/** The fields employees fill in: stored fields with the kind's system fields merged in. */
export async function formFields(
  f: FormRow,
  load = systemFieldsLoader(f.orgId)
): Promise<StoredField[]> {
  const stored = parseFields(f.fieldsJson);
  if (!isBuiltInKind(f.kind)) return stored;
  return mergeFields(stored, await load(f.kind));
}

export async function view(f: FormRow, load = systemFieldsLoader(f.orgId)) {
  return {
    id: f.id,
    docId: `form:${f.id}`,
    name: f.name,
    description: f.description,
    icon: f.icon,
    color: f.color,
    kind: f.kind,
    isSystem: f.isSystem,
    workflowType: f.workflowType,
    active: f.active,
    sortOrder: f.sortOrder,
    fields: await formFields(f, load),
    updatedAt: f.updatedAt
  };
}
export type FormView = Awaited<ReturnType<typeof view>>;

async function listForms(
  orgId: string,
  onlyActive: boolean,
  db: Db = sql
): Promise<FormRow[]> {
  const rows = await db`
    select ${FORM_COLS(db)} from request_form
    where org_id = ${orgId} ${onlyActive ? db`and active` : db``}
    order by sort_order, id`;
  return rows as unknown as FormRow[];
}

async function views(orgId: string, rows: FormRow[]) {
  const load = systemFieldsLoader(orgId);
  return Promise.all(rows.map((f) => view(f, load)));
}

// ------------------------------------------------------------------ endpoints

/** GET /v1/request-forms: active forms of my company, to fill in. */
export async function active(p: Principal) {
  await ensureBuiltInForms(p.orgId);
  return views(p.orgId, await listForms(p.orgId, true));
}

/** GET /v1/request-forms/all: every form, also inactive ones (settings.manage). */
export async function all(p: Principal) {
  await requirePermission(p, SETTINGS);
  await ensureBuiltInForms(p.orgId);
  return views(p.orgId, await listForms(p.orgId, false));
}

/** A form of the company, or 404 "Form not found.". */
export async function own(
  orgId: string,
  id: number,
  db: Db = sql
): Promise<FormRow> {
  const [f] = await db`select ${FORM_COLS(
    db
  )} from request_form where id = ${id} and org_id = ${orgId}`;
  if (!f) throw notFound('Form not found.');
  return f as unknown as FormRow;
}

/** The company's built-in form of this kind. */
export async function builtIn(
  orgId: string,
  kind: FormKind,
  db: Db = sql
): Promise<FormRow> {
  await ensureBuiltInForms(orgId, db);
  const [f] = await db`select ${FORM_COLS(
    db
  )} from request_form where org_id = ${orgId} and kind = ${kind} order by id limit 1`;
  if (!f) throw notFound('Form not found.');
  return f as unknown as FormRow;
}

const ALREADY: Record<string, string> = {
  LEAVE: 'Your company already has a leave form.',
  OVERTIME: 'Your company already has an overtime form.',
  ATTENDANCE_CORRECTION:
    'Your company already has an attendance correction form.'
};

/** POST /v1/request-forms (id null) and PUT /v1/request-forms/{id}: only the keys sent change. */
export async function save(
  p: Principal,
  id: number | null,
  body: Record<string, unknown>
) {
  await requirePermission(p, SETTINGS);
  const orgId = p.orgId;
  await ensureBuiltInForms(orgId);
  return sql.begin(async (tx) => {
    let f: FormRow | null = null;
    let kind: FormKind = 'CUSTOM';
    if (id != null) {
      f = await own(orgId, id, tx);
      kind = f.kind;
    } else {
      const wanted = str(body.kind);
      if (wanted && isBuiltInKind(wanted)) {
        throw conflict(ALREADY[wanted]);
      }
    }
    const isNew = f == null;

    const has = (k: string) => Object.prototype.hasOwnProperty.call(body, k);
    let name = f?.name ?? null;
    if (isNew || has('name')) {
      const n = str(body.name);
      if (n == null || n.trim() === '')
        throw badRequest('Give the form a name.');
      if (n.trim().length > 120)
        throw badRequest('The name may be at most 120 characters.');
      name = n.trim();
    }
    let description = f?.description ?? null;
    if (has('description')) {
      const d = str(body.description);
      if (d != null && d.length > 1000)
        throw badRequest('The description may be at most 1000 characters.');
      description = d == null || d.trim() === '' ? null : d.trim();
    }
    let color = f?.color ?? null;
    if (has('color')) {
      const c = str(body.color);
      if (c != null && c.trim() !== '' && !COLOR.test(c))
        throw badRequest('Choose a colour like #4F46E5.');
      color = c == null || c.trim() === '' ? null : c;
    }
    let icon = f?.icon ?? null;
    if (has('icon')) {
      const i = str(body.icon);
      if (i != null && i.trim() !== '' && !ICON.test(i))
        throw badRequest('Unknown icon.');
      icon = i == null || i.trim() === '' ? null : i;
    }
    const active = has('active') ? body.active !== false : f?.active ?? true;
    let workflowType: WorkflowType =
      f?.workflowType ?? kindOf(kind).defaults.workflowType;
    if (has('workflowType') && body.workflowType != null) {
      const w = String(body.workflowType).toUpperCase() as WorkflowType;
      if (!WORKFLOW_TYPES.includes(w))
        throw badRequest('Unknown workflow type.');
      workflowType = w;
    }
    let fieldsJson = f?.fieldsJson ?? '[]';
    if (isNew || has('fields')) {
      const sys = isBuiltInKind(kind)
        ? await kindOf(kind).systemFields(orgId, tx)
        : [];
      fieldsJson = JSON.stringify(cleanFields(body.fields, sys));
    }
    const now = nowLocal();
    let row: FormRow;
    if (isNew) {
      const [{ n }] =
        await tx`select count(*)::int as n from request_form where org_id = ${orgId}`;
      const [r] = await tx`
        insert into request_form (org_id, name, description, icon, color, kind, fields_json, active, sort_order,
                                  created_at, updated_at, is_system, workflow_type)
        values (${orgId}, ${name}, ${description}, ${icon}, ${color}, 'CUSTOM', ${fieldsJson}, ${active}, ${Number(
          n
        )},
                ${now}, ${now}, false, ${workflowType})
        returning ${FORM_COLS(tx)}`;
      row = r as unknown as FormRow;
    } else {
      const [r] = await tx`
        update request_form set name = ${name}, description = ${description}, icon = ${icon}, color = ${color},
          fields_json = ${fieldsJson}, active = ${active}, workflow_type = ${workflowType}, updated_at = ${now}
        where id = ${f!.id} and org_id = ${orgId}
        returning ${FORM_COLS(tx)}`;
      row = r as unknown as FormRow;
    }
    return view(row, systemFieldsLoader(orgId, tx));
  });
}

/** DELETE /v1/request-forms/{id}: requests already sent keep their own copy of the form. */
export async function remove(p: Principal, id: number): Promise<void> {
  await requirePermission(p, SETTINGS);
  const f = await own(p.orgId, id);
  if (f.isSystem || isBuiltInKind(f.kind))
    throw badRequest('A built-in form cannot be deleted. Turn it off instead.');
  await sql`delete from request_form where id = ${id} and org_id = ${p.orgId}`;
}

/** PUT /v1/request-forms/order: {ids} first first; forms not listed keep their order after them. */
export async function reorder(p: Principal, ids: unknown) {
  await requirePermission(p, SETTINGS);
  const orgId = p.orgId;
  await ensureBuiltInForms(orgId);
  const list = Array.isArray(ids)
    ? ids.map(Number).filter((n) => Number.isFinite(n))
    : [];
  await sql.begin(async (tx) => {
    const forms = await listForms(orgId, false, tx);
    const pos = new Map<number, number>();
    list.forEach((id, i) => {
      if (!pos.has(id)) pos.set(id, i);
    });
    for (const f of forms) {
      const order = pos.get(f.id) ?? forms.length + f.sortOrder;
      if (order !== f.sortOrder) {
        await tx`update request_form set sort_order = ${order}, updated_at = ${nowLocal()} where id = ${
          f.id
        } and org_id = ${orgId}`;
      }
    }
  });
  return views(orgId, await listForms(orgId, false));
}

// ------------------------------------------------------------------ document types (docId)

export const DOC_ID_ERROR =
  'docId must be leave, overtime, forms or form:<id>.';

/** What a docId selects in lists: one kind, every HR form ("forms"), or one form. */
export type DocFilter = {
  kind?: FormKind;
  formsOnly?: boolean;
  formId?: number;
} | null;

/** docId of a list/query: leave | overtime | forms | form:<id> (or formId); null = everything. 400 otherwise. */
export function parseDocFilter(raw: unknown, formIdRaw?: unknown): DocFilter {
  if (formIdRaw != null && String(formIdRaw).trim() !== '') {
    const n = Number(formIdRaw);
    if (!Number.isInteger(n) || n <= 0)
      throw badRequest('The formId is not valid.');
    return { formId: n };
  }
  const d = raw == null ? '' : String(raw).trim().toLowerCase();
  if (d === '' || d === 'all') return null;
  if (d === 'leave') return { kind: 'LEAVE' };
  if (d === 'overtime') return { kind: 'OVERTIME' };
  if (d === 'attendance_correction' || d === 'attendance-correction')
    return { kind: 'ATTENDANCE_CORRECTION' };
  if (d === 'forms') return { formsOnly: true };
  const m = /^form:(\d{1,18})$/.exec(d);
  if (m) return { formId: Number(m[1]) };
  throw badRequest(DOC_ID_ERROR);
}

/** The form a new request is sent with: {docId} (leave / overtime aliases, form:<id>) or {formId}. */
export async function resolveForm(
  orgId: string,
  docId: unknown,
  formId: unknown,
  db: Db = sql
): Promise<FormRow> {
  if (
    typeof formId === 'number' ||
    (typeof formId === 'string' && formId.trim() !== '')
  ) {
    const n = Number(formId);
    if (!Number.isInteger(n) || n <= 0) throw badRequest('Choose a form.');
    await ensureBuiltInForms(orgId, db);
    return own(orgId, n, db);
  }
  if (docId == null || String(docId).trim() === '')
    throw badRequest('Choose a form.');
  const f = parseDocFilter(docId);
  if (f?.kind) return builtIn(orgId, f.kind, db);
  if (f?.formId) {
    await ensureBuiltInForms(orgId, db);
    return own(orgId, f.formId, db);
  }
  throw badRequest('Choose one form: docId form:<id>.');
}

/** GET /v1/docs: the document types I can send (active forms, built-in ones included). */
export async function docs(p: Principal) {
  const forms = await active(p);
  return forms.map((f) => ({
    docId: f.docId,
    formId: f.id,
    kind: f.kind,
    name: f.name,
    alias:
      f.kind === 'LEAVE' ? 'leave' : f.kind === 'OVERTIME' ? 'overtime' : null,
    form: f
  }));
}
