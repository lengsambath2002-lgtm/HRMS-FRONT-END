import 'server-only';
import { badRequest } from '../http';
import type { FormField } from './kinds';

/**
 * Port of request/service/FormFields.java: checks the fields of a form HR designs and the values an employee
 * sends. Pure functions (no database). Field types are Java's names (TEXT, TEXTAREA, NUMBER, AMOUNT, DATE,
 * DATE_RANGE, TIME, SELECT, YES_NO, FILE); the lower-case names of lib/server/requests/kinds.ts are accepted
 * and mapped (money → AMOUNT, checkbox → YES_NO, daterange → DATE_RANGE, …).
 *
 * Built-in forms (LEAVE, OVERTIME, ATTENDANCE_CORRECTION) store HR's version of the kind's system fields
 * (label/help/order only) plus HR's extra fields; `mergeFields` rebuilds what employees see.
 */

export const TYPES = [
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
export const MAX_FIELDS = 30;
/** How far back an attendance correction may go. */
export const CORRECTION_DAYS_BACK = 60;
/** Keys the request body uses for approvers / cc; never field keys. */
export const RESERVED_KEYS = new Set(['approverLoginId', 'referrerLoginIds']);

const KEY = /^[A-Za-z][A-Za-z0-9_]{0,39}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const TYPE_ALIASES: Record<string, string> = {
  text: 'TEXT',
  textarea: 'TEXTAREA',
  number: 'NUMBER',
  money: 'AMOUNT',
  amount: 'AMOUNT',
  date: 'DATE',
  daterange: 'DATE_RANGE',
  date_range: 'DATE_RANGE',
  time: 'TIME',
  select: 'SELECT',
  checkbox: 'YES_NO',
  yes_no: 'YES_NO',
  file: 'FILE'
};

/** Java type name for a field type (unknown names are upper-cased: DATETIME, MULTISELECT, USER). */
export function normalizeType(t: unknown): string {
  const s = t == null ? '' : String(t).trim();
  return TYPE_ALIASES[s.toLowerCase()] ?? s.toUpperCase();
}

export type Json = Record<string, unknown>;
/** A field as stored in fields_json / served to the frontend. */
export type StoredField = Json & { key: string; label: string; type: string };

export const str = (o: unknown): string | null =>
  o == null ? null : String(o);
const isObj = (o: unknown): o is Json =>
  !!o && typeof o === 'object' && !Array.isArray(o);

export function parseFields(json: string | null | undefined): StoredField[] {
  try {
    const v = JSON.parse(json ?? '[]');
    return Array.isArray(v) ? (v.filter(isObj) as StoredField[]) : [];
  } catch {
    return [];
  }
}

export function parseValues(json: string | null | undefined): Json {
  try {
    const v = JSON.parse(json ?? '{}');
    return isObj(v) ? v : {};
  } catch {
    return {};
  }
}

// ---------------------------------------------------------------- form design (HR)

/** One extra (non-system) field, checked as FormFields.cleanFields did. */
function cleanOne(m: Json, key: string): StoredField {
  const label = str(m.label);
  if (label == null || label.trim() === '')
    throw badRequest('Every field needs a label.');
  if (label.length > 120)
    throw badRequest('A field label may be at most 120 characters.');
  const type = normalizeType(m.type);
  if (!(TYPES as readonly string[]).includes(type))
    throw badRequest(`Field "${label}": unknown type.`);
  const f: StoredField = {
    key,
    label: label.trim(),
    type,
    required: m.required === true
  };
  const help = str(m.help);
  if (help != null && help.trim() !== '') {
    if (help.length > 300)
      throw badRequest(
        `Field "${label}": the hint may be at most 300 characters.`
      );
    f.help = help.trim();
  }
  if (type === 'SELECT') {
    const opts = m.options;
    if (!Array.isArray(opts) || opts.length === 0)
      throw badRequest(`Field "${label}": add at least one choice.`);
    const clean: string[] = [];
    for (const op of opts) {
      // accept {value, label} objects as well as plain strings
      const s = isObj(op) ? str(op.value ?? op.label) : str(op);
      if (s == null || s.trim() === '') continue;
      if (s.length > 80)
        throw badRequest(
          `Field "${label}": a choice may be at most 80 characters.`
        );
      if (!clean.includes(s.trim())) clean.push(s.trim());
    }
    if (clean.length === 0)
      throw badRequest(`Field "${label}": add at least one choice.`);
    if (clean.length > 30)
      throw badRequest(`Field "${label}": at most 30 choices.`);
    f.options = clean;
  }
  if (type === 'AMOUNT') f.currency = str(m.currency) === 'KHR' ? 'KHR' : 'USD';
  return f;
}

/**
 * Checks and tidies a form's fields (FormFields.cleanFields). For a built-in form, `system` are the kind's
 * system fields: HR may change their label and hint and move them, never remove or retype them (missing
 * ones are put back first); extra fields may not reuse their keys.
 */
export function cleanFields(
  raw: unknown,
  system: FormField[] = []
): StoredField[] {
  if (raw != null && !Array.isArray(raw))
    throw badRequest('Fields must be a list.');
  const list = (raw ?? []) as unknown[];
  const sys = new Map(system.map((f) => [f.key, f]));
  const out: StoredField[] = [];
  const keys = new Set<string>();
  let n = 0;
  for (const o of list) {
    if (!isObj(o)) throw badRequest('Each field must be an object.');
    const given = str(o.key);
    if (given != null && sys.has(given)) {
      if (keys.has(given)) continue;
      const base = sys.get(given)!;
      const f: StoredField = {
        key: base.key,
        label: base.label,
        type: normalizeType(base.type),
        system: true
      };
      const label = str(o.label);
      if (label != null && label.trim() !== '' && label.length <= 120)
        f.label = label.trim();
      const help = str(o.help);
      if (help != null && help.trim() !== '' && help.length <= 300)
        f.help = help.trim();
      out.push(f);
      keys.add(given);
      continue;
    }
    n++;
    let key = given;
    if (key == null || key.trim() === '') {
      let i = n;
      let k: string;
      do k = 'f' + i++;
      while (keys.has(k) || sys.has(k));
      key = k;
    }
    if (!KEY.test(key))
      throw badRequest(
        `Field key "${key}" may use letters, digits and _ only.`
      );
    if (RESERVED_KEYS.has(key) || keys.has(key))
      throw badRequest(`Two fields have the key "${key}".`);
    keys.add(key);
    out.push(cleanOne(o, key));
  }
  // system fields HR left out come back first, in the kind's order
  const missing = system
    .filter((f) => !keys.has(f.key))
    .map(
      (f) =>
        ({
          key: f.key,
          label: f.label,
          type: normalizeType(f.type),
          system: true
        }) as StoredField
    );
  const all = [...missing, ...out];
  if (all.length > MAX_FIELDS)
    throw badRequest(`A form may have at most ${MAX_FIELDS} fields.`);
  if (all.length === 0) throw badRequest('Add at least one field.');
  return all;
}

/**
 * What employees see: the stored fields with each system field replaced by the kind's current one (options
 * filled for the company, type and required from the kind) keeping HR's label/hint; system fields the stored
 * list lacks are put first. `system: true` and `fixed: true` mark them.
 */
export function mergeFields(
  stored: StoredField[],
  system: FormField[]
): StoredField[] {
  const sys = new Map(system.map((f) => [f.key, f]));
  const seen = new Set<string>();
  const out: StoredField[] = [];
  const toServed = (base: FormField, over?: StoredField): StoredField => {
    const f: StoredField = {
      ...base,
      key: base.key,
      label: base.label,
      type: normalizeType(base.type),
      required: !!base.required,
      system: true,
      fixed: true
    };
    if (over) {
      const l = str(over.label);
      if (l && l.trim()) f.label = l.trim();
      const h = str(over.help);
      if (h && h.trim()) f.help = h.trim();
    }
    return f;
  };
  for (const f of stored) {
    const base = sys.get(f.key);
    if (base) {
      if (seen.has(f.key)) continue;
      seen.add(f.key);
      out.push(toServed(base, f));
    } else if (!f.system && !f.fixed) {
      out.push(f);
    }
  }
  const missing = system
    .filter((f) => !seen.has(f.key))
    .map((f) => toServed(f));
  return [...missing, ...out];
}

// ---------------------------------------------------------------- answers (employee)

function empty(v: unknown): boolean {
  if (v == null) return true;
  if (typeof v === 'string') return v.trim() === '';
  if (Array.isArray(v)) return v.length === 0;
  if (isObj(v))
    return Object.keys(v).length === 0 || (empty(v.from) && empty(v.to));
  return false;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
function validDate(s: string): boolean {
  if (!ISO_DATE.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export function parseDate(v: unknown, label: string): string {
  const s = v == null ? '' : String(v).trim().slice(0, 10);
  if (!validDate(s)) throw badRequest(`${label}: enter a date.`);
  return s;
}

/** Whole days from a to b (b − a), both yyyy-MM-dd. */
export function daysBetween(a: string, b: string): number {
  return Math.round(
    (Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000
  );
}

/** "HH:mm" from "HH:mm", "HH:mm:ss" or {hour, minute}; null when it is not a time. */
export function parseHm(v: unknown): string | null {
  if (isObj(v) && v.hour != null) {
    const h = Number(v.hour);
    const m = Number(v.minute ?? 0);
    if (
      !Number.isInteger(h) ||
      !Number.isInteger(m) ||
      h < 0 ||
      h > 23 ||
      m < 0 ||
      m > 59
    )
      return null;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
  let s = v == null ? '' : String(v).trim();
  if (s.length === 8 && /:\d{2}$/.test(s)) s = s.substring(0, 5);
  return TIME.test(s) ? s : null;
}

function value(
  f: StoredField,
  type: string,
  label: string,
  v: unknown
): unknown {
  switch (type) {
    case 'TEXT':
    case 'TEXTAREA': {
      const s = String(v).trim();
      const max = type === 'TEXT' ? 500 : 4000;
      if (s.length > max)
        throw badRequest(`${label}: at most ${max} characters.`);
      return s;
    }
    case 'NUMBER':
    case 'AMOUNT': {
      const s = String(v).trim();
      if (!/^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/.test(s))
        throw badRequest(`${label}: enter a number.`);
      const d = Number(s);
      if (type === 'AMOUNT' && d < 0)
        throw badRequest(`${label}: cannot be negative.`);
      if (Math.abs(d) > 1e12) throw badRequest(`${label}: too large.`);
      const tooPrecise = /[eE]/.test(s)
        ? Math.round(d * 100) / 100 !== d
        : (s.split('.')[1]?.replace(/0+$/, '') ?? '').length > 2;
      if (tooPrecise) throw badRequest(`${label}: at most 2 decimals.`);
      return String(d); // BigDecimal.stripTrailingZeros().toPlainString()
    }
    case 'DATE':
      return parseDate(v, label);
    case 'DATE_RANGE': {
      if (!isObj(v))
        throw badRequest(`${label}: choose the first and last day.`);
      const from = parseDate(v.from, label);
      const to = parseDate(v.to, label);
      if (to < from)
        throw badRequest(`${label}: the last day is before the first.`);
      if (daysBetween(from, to) > 366)
        throw badRequest(`${label}: at most one year.`);
      return { from, to };
    }
    case 'TIME': {
      const s = parseHm(v);
      if (!s) throw badRequest(`${label}: enter a time as HH:MM.`);
      return s;
    }
    case 'SELECT': {
      const s = String(v).trim();
      const opts = Array.isArray(f.options)
        ? f.options.map((o) => (isObj(o) ? str(o.value) : str(o)))
        : [];
      if (!opts.includes(s))
        throw badRequest(`${label}: choose one of the choices.`);
      return s;
    }
    case 'YES_NO': {
      if (typeof v === 'boolean') return v;
      const s = String(v).trim().toLowerCase();
      if (s === 'true' || s === 'yes') return true;
      if (s === 'false' || s === 'no') return false;
      throw badRequest(`${label}: answer yes or no.`);
    }
    case 'FILE': {
      // the address of a file uploaded first (POST /files/upload); never a script link
      const s = String(v).trim();
      if (
        s.length > 500 ||
        !(
          s.startsWith('https://') ||
          s.startsWith('http://') ||
          s.startsWith('/')
        ) ||
        s.startsWith('//')
      ) {
        throw badRequest(`${label}: upload the file again.`);
      }
      return s;
    }
    default:
      throw badRequest(`${label}: unknown type.`);
  }
}

/**
 * Checks the values against these fields (FormFields.cleanValues without the attendance-correction part,
 * which lives in kinds/attendanceCorrection.ts); returns only these fields' values, tidied.
 */
export function cleanValues(
  fields: StoredField[],
  values: Json | null | undefined
): Json {
  const input = values ?? {};
  const out: Json = {};
  for (const f of fields) {
    const key = String(f.key);
    const label = String(f.label);
    const v = input[key];
    if (empty(v)) {
      if (f.required === true) throw badRequest(`${label}: required.`);
      continue;
    }
    out[key] = value(f, normalizeType(f.type), label, v);
  }
  return out;
}
