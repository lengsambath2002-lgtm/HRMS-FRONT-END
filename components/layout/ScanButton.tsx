'use client';
/**
 * The big round Scan button in the phone tab bar. It is not a link: press and hold (HOLD_MS),
 * a ring fills, then the phone checks in or out from its location and, when that is recorded,
 * opens the Attendance list. Letting go early only shows a reminder to hold.
 */
import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { Fingerprint } from 'lucide-react';
import { Spinner } from '@nextui-org/react';
import { usePunch } from '@/features/attendance/hooks/usePunch';
import { myCheckIn } from '@/features/checkin/api/checkin';
import { sharedRequest } from '@/lib/sharedRequest';
import { viaBootstrap } from '@/lib/api/bootstrap';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { cn } from '@/lib/utils';

const HOLD_MS = 800;
const ATTENDANCE = '/summary/attendance';
const R = 36; // ring radius (svg units)
const C = 2 * Math.PI * R;

export default function ScanButton() {
  const { t } = useI18n();
  const router = useRouter();
  const pathname = usePathname() || '/';
  const busy = usePunch((s) => s.busy);
  // what holding will do next: Check In or Check Out (reloaded after every punch)
  const version = usePunch((s) => s.version);
  const [next, setNext] = useState<'CHECK_IN' | 'CHECK_OUT' | null>(null);
  // checked out today: still "Check Out" (a later check-out updates the time) but green, the day is done
  const [done, setDone] = useState(false);
  useEffect(() => {
    let live = true;
    // first load of the page: today's status comes with /v1/me/bootstrap; after a punch, ask again
    const load = () =>
      version === 0
        ? viaBootstrap('checkinToday', myCheckIn)
        : sharedRequest(`ckin:me:${version}`, myCheckIn, 5_000);
    load()
      .then((r: any) => {
        if (!live) return;
        setNext(r.data.payload.next);
        setDone(!!r.data.payload.checkedOut);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [version]);
  const idleLabel =
    next === 'CHECK_OUT'
      ? t('nav.checkOutBtn')
      : next === 'CHECK_IN'
      ? t('nav.checkInBtn')
      : t('nav.scan');
  const punch = usePunch((s) => s.punch);
  const [progress, setProgress] = useState(0);
  const start = useRef<number | null>(null);
  const raf = useRef<number | null>(null);
  const fired = useRef(false);

  const stop = () => {
    if (raf.current) cancelAnimationFrame(raf.current);
    raf.current = null;
    start.current = null;
  };
  useEffect(() => stop, []);

  const tick = () => {
    if (start.current === null) return;
    const p = Math.min(1, (performance.now() - start.current) / HOLD_MS);
    setProgress(p);
    if (p >= 1) {
      fired.current = true;
      stop();
      if (typeof navigator !== 'undefined') navigator.vibrate?.(40);
      punch(t)
        .then((ok) => {
          // the check-in page shows the result itself
          if (
            ok &&
            !pathname.startsWith(ATTENDANCE) &&
            !pathname.startsWith('/checkin')
          )
            router.push(ATTENDANCE);
        })
        .finally(() => setProgress(0));
      return;
    }
    raf.current = requestAnimationFrame(tick);
  };

  const down = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (busy) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    fired.current = false;
    start.current = performance.now();
    raf.current = requestAnimationFrame(tick);
  };

  const up = () => {
    if (start.current === null) return; // already fired, or never started
    stop();
    setProgress(0);
    if (fired.current) return;
    toast(t('ckin.holdTip'), { icon: '👆', id: 'hold-tip' });
  };

  const cancel = () => {
    stop();
    setProgress(0);
  };

  const active = progress > 0 || !!busy;
  // green: not checked in yet, or already checked out today; red: at work (hold to check out)
  const tone =
    next === 'CHECK_IN' || (next === 'CHECK_OUT' && done)
      ? {
          bg: active ? 'bg-emerald-700' : 'bg-emerald-600',
          shadow: 'shadow-emerald-600/30',
          ring: 'stroke-emerald-500',
          text: 'text-emerald-600 dark:text-emerald-400'
        }
      : next === 'CHECK_OUT'
      ? {
          bg: active ? 'bg-rose-700' : 'bg-rose-600',
          shadow: 'shadow-rose-600/30',
          ring: 'stroke-rose-500',
          text: 'text-rose-600 dark:text-rose-400'
        }
      : {
          bg: active ? 'bg-indigo-700' : 'bg-indigo-600',
          shadow: 'shadow-indigo-600/30',
          ring: 'stroke-emerald-400',
          text: 'text-indigo-600 dark:text-indigo-400'
        };

  return (
    <div className="flex flex-1 flex-col items-center justify-end pb-1.5">
      <button
        type="button"
        data-testid="scan-button"
        aria-label={t('ckin.holdTip')}
        onPointerDown={down}
        onPointerUp={up}
        onPointerCancel={cancel}
        onContextMenu={(e) => e.preventDefault()}
        style={{ WebkitTouchCallout: 'none' }}
        className="relative -mt-10 flex h-[76px] w-[76px] touch-none select-none items-center justify-center rounded-full"
      >
        {/* progress ring while holding */}
        <svg
          viewBox="0 0 80 80"
          className="pointer-events-none absolute inset-0 h-full w-full -rotate-90"
          aria-hidden
        >
          <circle
            cx="40"
            cy="40"
            r={R}
            fill="none"
            strokeWidth="4"
            className="stroke-white dark:stroke-background"
          />
          <circle
            cx="40"
            cy="40"
            r={R}
            fill="none"
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - progress)}
            className={cn(tone.ring, progress === 0 && 'opacity-0')}
          />
        </svg>
        <span
          className={cn(
            'flex h-16 w-16 items-center justify-center rounded-full text-white shadow-lg transition duration-150',
            tone.shadow,
            tone.bg,
            progress > 0 && 'scale-95'
          )}
        >
          {busy ? (
            <Spinner size="sm" color="white" />
          ) : (
            <Fingerprint size={34} strokeWidth={1.75} aria-hidden />
          )}
        </span>
      </button>
      <span
        className={cn(
          'line-clamp-1 max-w-[88px] break-words text-xs font-medium',
          tone.text
        )}
      >
        {busy
          ? busy === 'locating'
            ? t('ckin.locating')
            : t('ckin.sending')
          : progress > 0
          ? t('ckin.holding')
          : idleLabel}
      </span>
    </div>
  );
}
