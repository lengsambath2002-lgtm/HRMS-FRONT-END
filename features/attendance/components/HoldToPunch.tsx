'use client';
/**
 * The big "Hold to check in / out" button of the Attendance page. Same action as the round Scan button
 * of the tab bar: press and hold (HOLD_MS) so a pocket tap never punches, then usePunch().punch() sends
 * the phone's location to the same API. Works with touch, mouse and the keyboard (hold Space or Enter).
 */
import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { FingerScan } from 'iconsax-react';
import { usePunch } from '@/features/attendance/hooks/usePunch';
import { Spinner } from '@/components/ui/skeletons';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { cn } from '@/lib/utils';

const HOLD_MS = 800;

export default function HoldToPunch({
  next,
  className
}: {
  next: 'CHECK_IN' | 'CHECK_OUT';
  className?: string;
}) {
  const { t } = useI18n();
  const busy = usePunch((s) => s.busy);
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
      punch(t).finally(() => setProgress(0));
      return;
    }
    raf.current = requestAnimationFrame(tick);
  };
  const begin = () => {
    if (busy || start.current !== null) return;
    fired.current = false;
    start.current = performance.now();
    raf.current = requestAnimationFrame(tick);
  };
  const end = () => {
    if (start.current === null) return;
    stop();
    setProgress(0);
    if (!fired.current)
      toast(t('ckin.holdTip'), { icon: '👆', id: 'hold-tip' });
  };
  const cancel = () => {
    stop();
    setProgress(0);
  };

  const out = next === 'CHECK_OUT';
  const label = out ? t('att.holdOut') : t('att.holdIn');
  return (
    <button
      type="button"
      data-testid="hold-to-punch"
      aria-label={label}
      aria-busy={!!busy}
      disabled={!!busy}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture?.(e.pointerId);
        begin();
      }}
      onPointerUp={end}
      onPointerCancel={cancel}
      onKeyDown={(e) => {
        if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
          e.preventDefault();
          begin();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === ' ' || e.key === 'Enter') end();
      }}
      onBlur={cancel}
      onContextMenu={(e) => e.preventDefault()}
      style={{ WebkitTouchCallout: 'none' }}
      className={cn(
        'relative flex min-h-14 w-full touch-none select-none items-center justify-center gap-2 overflow-hidden rounded-2xl px-5 text-base font-semibold text-white shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-wait',
        out
          ? 'bg-rose-600 hover:bg-rose-700 dark:bg-rose-600'
          : 'bg-primary hover:bg-primary-hover',
        className
      )}
    >
      {/* fills from the left while held */}
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 bg-black/20"
        style={{ width: `${progress * 100}%` }}
      />
      <span className="relative flex items-center gap-2">
        {busy ? (
          <>
            <Spinner size="sm" className="text-white" />
            {busy === 'locating' ? t('ckin.locating') : t('ckin.sending')}
          </>
        ) : (
          <>
            <FingerScan size={22} color="currentColor" aria-hidden />
            {label}
          </>
        )}
      </span>
    </button>
  );
}
