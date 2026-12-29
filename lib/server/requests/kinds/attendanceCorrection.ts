import 'server-only';
import { badRequest } from '../../http';
import { todayLocal } from '../../time';
import type { Db } from '../../db';
import type {
  FormField,
  KindContext,
  RequestKind,
  RequestRow,
  TypedValues
} from '../kinds';
import {
  CORRECTION_DAYS_BACK,
  cleanValues,
  daysBetween,
  parseHm,
  type StoredField
} from '../fields';

/**
 * ATTENDANCE_CORRECTION: port of FormRequestService's attendance correction and AttendanceCorrector.
 *
 * Fields: date (required), checkIn, checkOut. Rules (FormFields.cleanValues): the date is not in the future
 * and at most 60 days back; a check-in or a check-out (or both); the check-in before the check-out.
 * Approved: the corrected check-in becomes the day's first punch and the corrected check-out its last; punches
 * outside them (and at exactly those times) are dropped; the added punches have source CORRECTION and
 * source_ref "Request #<id>"; then every punch is renumbered (scan_order 0..n) and the first is CHECK_IN, the
 * others CHECK_OUT. A note of what changed is kept in form_request.applied_note.
 */

export const SOURCE = 'CORRECTION';
const CHECK_IN = 0; // ScanStatus ordinal
const CHECK_OUT = 1;

const FIELDS: FormField[] = [
  { key: 'date', label: 'Date', type: 'date', required: true, system: true },
  {
    key: 'checkIn',
    label: 'Check-in time',
    type: 'time',
    required: false,
    system: true
  },
  {
    key: 'checkOut',
    label: 'Check-out time',
    type: 'time',
    required: false,
    system: true
  }
];
const STORED: StoredField[] = [
  { key: 'date', label: 'Date', type: 'DATE', required: true },
  { key: 'checkIn', label: 'Check-in time', type: 'TIME', required: false },
  { key: 'checkOut', label: 'Check-out time', type: 'TIME', required: false }
];

interface Scan {
  scanTime: string; // HH:mm:ss
  scanStatus: number | null;
  source: string | null;
  sourceRef: string | null;
}

const hms = (hm: string | null | undefined): string | null => {
  if (!hm) return null;
  const s = parseHm(hm);
  return s ? `${s}:00` : null;
};
const hm = (t: string) => t.substring(0, 5);

/** AttendanceCorrector.correct: the day's punches after the correction, in time order. */
export function correct(
  current: Scan[],
  checkIn: string | null,
  checkOut: string | null,
  ref: string
): Scan[] {
  const out: Scan[] = [];
  for (const s of current) {
    const t = s.scanTime;
    if (checkIn != null && t < checkIn) continue;
    if (checkOut != null && t > checkOut) continue;
    if (
      (checkIn != null && t === checkIn) ||
      (checkOut != null && t === checkOut)
    )
      continue;
    out.push({ ...s });
  }
  if (checkIn != null)
    out.push({
      scanTime: checkIn,
      scanStatus: CHECK_IN,
      source: SOURCE,
      sourceRef: ref
    });
  if (checkOut != null)
    out.push({
      scanTime: checkOut,
      scanStatus: CHECK_OUT,
      source: SOURCE,
      sourceRef: ref
    });
  out.sort((a, b) =>
    a.scanTime < b.scanTime ? -1 : a.scanTime > b.scanTime ? 1 : 0
  );
  out.forEach((s, i) => (s.scanStatus = i === 0 ? CHECK_IN : CHECK_OUT));
  return out;
}

/** AttendanceCorrector.span: "no punches" | "in 08:00:00" | "in 08:00:00, out 17:00:00". */
function span(scans: Scan[]): string {
  if (scans.length === 0) return 'no punches';
  const times = scans.map((s) => s.scanTime).sort();
  const t = (x: string) => (x.endsWith(':00') ? x.substring(0, 5) : x); // LocalTime.toString drops :00 seconds
  return scans.length === 1
    ? `in ${t(times[0])}`
    : `in ${t(times[0])}, out ${t(times[times.length - 1])}`;
}

async function loadScans(db: Db, attendanceId: number): Promise<Scan[]> {
  const rows = await db`
    select scan_time, scan_status, source, source_ref from attendance_scans
    where attendance_id = ${attendanceId} order by scan_order`;
  return rows.map((r) => ({
    scanTime: String(r.scanTime).substring(0, 8),
    scanStatus: r.scanStatus == null ? null : Number(r.scanStatus),
    source: r.source ?? null,
    sourceRef: r.sourceRef ?? null
  }));
}

async function saveScans(db: Db, attendanceId: number, scans: Scan[]) {
  await db`delete from attendance_scans where attendance_id = ${attendanceId}`;
  for (let i = 0; i < scans.length; i++) {
    const s = scans[i];
    await db`
      insert into attendance_scans (attendance_id, scan_order, scan_time, scan_status, source, source_ref)
      values (${attendanceId}, ${i}, ${s.scanTime}, ${s.scanStatus}, ${s.source}, ${s.sourceRef})`;
  }
}

function times(req: RequestRow): {
  day: string;
  checkIn: string | null;
  checkOut: string | null;
} {
  const v = req.values ?? {};
  const day = req.startDate ?? String(v.date ?? '').slice(0, 10);
  const checkIn = req.startTime
    ? req.startTime.substring(0, 8)
    : hms(v.checkIn as string);
  const checkOut = req.endTime
    ? req.endTime.substring(0, 8)
    : hms(v.checkOut as string);
  return { day, checkIn, checkOut };
}

export const attendanceCorrectionKind: RequestKind = {
  kind: 'ATTENDANCE_CORRECTION',
  defaults: {
    name: 'Attendance correction',
    icon: 'clock',
    workflowType: 'ATTENDANCE'
  },

  async systemFields() {
    return FIELDS.map((f) => ({ ...f }));
  },

  async validate(
    _ctx: KindContext,
    values: Record<string, unknown>
  ): Promise<TypedValues> {
    const out = cleanValues(STORED, values);
    const day = String(out.date);
    const today = todayLocal();
    if (day > today) throw badRequest('The date cannot be in the future.');
    if (daysBetween(day, today) > CORRECTION_DAYS_BACK) {
      throw badRequest(
        `Corrections can go back at most ${CORRECTION_DAYS_BACK} days.`
      );
    }
    const checkIn = (out.checkIn as string | undefined) ?? null;
    const checkOut = (out.checkOut as string | undefined) ?? null;
    if (checkIn == null && checkOut == null)
      throw badRequest('Give the check-in time, the check-out time, or both.');
    if (checkIn != null && checkOut != null && !(checkIn < checkOut)) {
      throw badRequest('The check-in time must be before the check-out time.');
    }
    return {
      startDate: day,
      endDate: day,
      startTime: hms(checkIn),
      endTime: hms(checkOut)
    };
  },

  async onApproved(ctx: KindContext, req: RequestRow) {
    const db = ctx.db;
    const { day, checkIn, checkOut } = times(req);
    if (!day) return;
    let [att] =
      await db`select id from attendances where user_id = ${req.userId} and date = ${day} for update`;
    if (!att) {
      [att] =
        await db`insert into attendances (user_id, date) values (${req.userId}, ${day}) returning id`;
    }
    const current = await loadScans(db, Number(att.id));
    const before = span(current);
    const scans = correct(current, checkIn, checkOut, `Request #${req.id}`);
    await saveScans(db, Number(att.id), scans);
    const note = `Attendance on ${day}: ${span(scans)} (was ${before})`;
    await db`update form_request set applied_note = ${note} where id = ${req.id}`;
  },

  /**
   * Undo (HR edits or reopens an approved correction): the punches this request added are removed and the
   * rest renumbered. Punches the correction dropped are not known any more and stay dropped (Spring had no undo).
   */
  async onWithdrawn(ctx: KindContext, req: RequestRow) {
    const db = ctx.db;
    const { day } = times(req);
    if (!day) return;
    const [att] =
      await db`select id from attendances where user_id = ${req.userId} and date = ${day} for update`;
    if (!att) return;
    const current = await loadScans(db, Number(att.id));
    const ref = `Request #${req.id}`;
    const kept = current.filter(
      (s) => !(s.source === SOURCE && s.sourceRef === ref)
    );
    if (kept.length === current.length) return;
    kept.forEach((s, i) => (s.scanStatus = i === 0 ? CHECK_IN : CHECK_OUT));
    await saveScans(db, Number(att.id), kept);
  },

  summary(req: RequestRow) {
    const { day, checkIn, checkOut } = times(req);
    const parts = [
      checkIn ? `in ${hm(checkIn)}` : null,
      checkOut ? `out ${hm(checkOut)}` : null
    ].filter(Boolean);
    return `${req.formName} · ${day}${
      parts.length ? ` (${parts.join(', ')})` : ''
    }`;
  }
};
