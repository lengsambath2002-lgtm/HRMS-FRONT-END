import 'server-only';
import type { FormKind, RequestKind } from './kinds';
import { leaveKind } from './kinds/leave';
import { overtimeKind } from './kinds/overtime';
import { attendanceCorrectionKind } from './kinds/attendanceCorrection';
import { customKind } from './kinds/custom';

/** kind → RequestKind (docs/REQUESTS_DESIGN.md "Kinds"). */
export const KINDS: Record<FormKind, RequestKind> = {
  LEAVE: leaveKind,
  OVERTIME: overtimeKind,
  ATTENDANCE_CORRECTION: attendanceCorrectionKind,
  CUSTOM: customKind
};

/** The built-in kinds every company gets one form of, in their default menu order. */
export const BUILT_IN_KINDS: Exclude<FormKind, 'CUSTOM'>[] = [
  'LEAVE',
  'OVERTIME',
  'ATTENDANCE_CORRECTION'
];

export const isBuiltInKind = (k: string): k is Exclude<FormKind, 'CUSTOM'> =>
  (BUILT_IN_KINDS as string[]).includes(k);

export function kindOf(kind: string | null | undefined): RequestKind {
  return KINDS[(kind ?? 'CUSTOM') as FormKind] ?? customKind;
}
