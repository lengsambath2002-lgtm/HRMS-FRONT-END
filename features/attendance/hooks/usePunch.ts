'use client';
/**
 * Check in / check out from the phone's location. Shared by the Scan button (press and hold) and
 * the Attendance page, so both show the same progress and refresh after a punch.
 */
import { create } from 'zustand';
import toast from 'react-hot-toast';
import {
  currentPosition,
  Punch,
  punchMobile
} from '@/features/checkin/api/checkin';
import { errorMessage } from '@/features/employees/api/management';
import { appNow } from '@/features/attendance/dayStatus';

type T = (key: string, vars?: Record<string, string | number>) => string;
const hhmm = (t: string) => t.slice(0, 5);
/** Today as YYYY-MM-DD in the company's time zone (UTC+7, whatever zone the phone is set to). */
export const localDay = (d = appNow()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;

type PunchState = {
  busy: 'locating' | 'sending' | null;
  position: { lat: number; lng: number; accuracy: number } | null;
  last: Punch | null;
  /** Local date (YYYY-MM-DD) of `last` and `position`; older ones are not shown. */
  day: string | null;
  /** Goes up after every recorded punch; pages reload their data when it changes. */
  version: number;
  /** Resolves true when the check-in / check-out was recorded. */
  punch: (t: T) => Promise<boolean>;
  /** A punch recorded elsewhere (QR): show the result and let pages reload. */
  recorded: (p: Punch, t: T) => void;
};

export function announcePunch(p: Punch, t: T) {
  if (p.duplicate)
    // A second tap right after a punch is taken as a double tap and not recorded: say when it will count
    toast(
      p.retryAt
        ? t(p.status === 'CHECK_IN' ? 'ckin.alreadyIn' : 'ckin.alreadyOut', {
            time: hhmm(p.time),
            at: p.retryAt.slice(0, 8)
          })
        : t('ckin.already', { time: hhmm(p.time) }),
      { icon: '⏳', duration: 7000 }
    );
  else if (p.lateness)
    toast(
      t(p.lateness === 'MISSED' ? 'ckin.countsMissed' : 'ckin.countsLate', {
        time: hhmm(p.time),
        limit: hhmm(p.limit || '')
      }),
      { icon: '⚠️', duration: 8000 }
    );
  else
    toast.success(
      t(p.status === 'CHECK_IN' ? 'ckin.checkedIn' : 'ckin.checkedOut', {
        time: hhmm(p.time),
        place: p.place || ''
      })
    );
}

export const usePunch = create<PunchState>((set, get) => ({
  busy: null,
  position: null,
  last: null,
  day: null,
  version: 0,
  recorded: (p, t) => {
    announcePunch(p, t);
    set((s) => ({ last: p, day: localDay(), version: s.version + 1 }));
  },
  punch: async (t) => {
    if (get().busy) return false;
    set({ busy: 'locating' });
    let p: GeolocationPosition;
    try {
      p = await currentPosition();
    } catch (e: any) {
      set({ busy: null });
      toast.error(
        e?.code === 1 ? t('ckin.locationDenied') : t('ckin.locationFailed'),
        { duration: 6000 }
      );
      return false;
    }
    const position = {
      lat: p.coords.latitude,
      lng: p.coords.longitude,
      accuracy: Math.round(p.coords.accuracy)
    };
    set({ position, day: localDay(), busy: 'sending' });
    try {
      const r = await punchMobile(position);
      get().recorded(r.data.payload, t);
      return true;
    } catch (e) {
      toast.error(errorMessage(e), { duration: 6000 });
      return false;
    } finally {
      set({ busy: null });
    }
  }
}));
