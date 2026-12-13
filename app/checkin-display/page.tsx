'use client';
import React, {
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState
} from 'react';
import { useSearchParams } from 'next/navigation';
import { Button } from '@nextui-org/react';
import { QRCodeSVG } from 'qrcode.react';
import { errorMessage } from '@/features/employees/api/management';
import { locationQr } from '@/features/checkin/api/checkin';
import { useBranding } from '@/hooks/useBranding';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { Skeleton } from '@/components/ui/skeleton';
import { Loading } from '@/components/ui/skeletons';

/**
 * Full-screen QR for a tablet or TV at the entrance (opened by HR from Attendance operations).
 * The code changes every 30 seconds, so a photo of it is useless a minute later.
 */
export default function CheckInDisplayPage() {
  return (
    <Suspense fallback={null}>
      <CheckInDisplay />
    </Suspense>
  );
}

function CheckInDisplay() {
  const { t } = useI18n();
  const params = useSearchParams();
  const id = Number(params.get('l'));
  const [token, setToken] = useState<string | null>(null);
  const [place, setPlace] = useState('');
  const [expiresAt, setExpiresAt] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(0);
  const brand = useBranding(
    typeof window !== 'undefined' ? localStorage.getItem('tid') : null
  );
  const timer = useRef<ReturnType<typeof setTimeout>>();

  const fetchCode = useCallback(() => {
    clearTimeout(timer.current);
    locationQr(id)
      .then((r) => {
        const p = r.data.payload;
        setToken(p.token);
        setPlace(p.location);
        setError(null);
        const ms = Math.max(1, p.expiresInSeconds) * 1000;
        setExpiresAt(Date.now() + ms);
        timer.current = setTimeout(fetchCode, ms + 300);
      })
      .catch((e) => {
        setError(errorMessage(e));
        timer.current = setTimeout(fetchCode, 15000);
      });
  }, [id]);

  useEffect(() => {
    if (id) fetchCode();
    return () => clearTimeout(timer.current);
  }, [id, fetchCode]);
  useEffect(() => {
    setNow(Date.now());
    const i = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(i);
  }, []);

  const url =
    token && typeof window !== 'undefined'
      ? `${window.location.origin}/checkin?t=${encodeURIComponent(token)}`
      : '';
  const left = Math.max(0, Math.ceil((expiresAt - now) / 1000));
  const clock = new Date(now);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-indigo-50 via-white to-cyan-50 p-6 pt-20 text-center">
      <div className="mb-6 flex flex-col items-center gap-2">
        {brand?.logo ? (
          <img
            src={brand.logo}
            alt={brand.name || ''}
            className="h-12 max-w-[240px] object-contain"
          />
        ) : (
          <p className="text-2xl font-bold text-slate-900">{brand?.name}</p>
        )}
        {place && <p className="text-lg font-medium text-slate-600">{place}</p>}
      </div>

      {error ? (
        <div className="space-y-3">
          <p className="text-lg font-semibold text-slate-900">
            {t('ckin.displayError')}
          </p>
          <p className="text-sm text-slate-500">{error}</p>
          <Button color="primary" className="bg-indigo-600" onPress={fetchCode}>
            {t('ckin.displayRetry')}
          </Button>
        </div>
      ) : !token ? (
        // the QR card and the line under it
        <Loading className="flex flex-col items-center">
          <Skeleton className="aspect-square w-[368px] max-w-[80vw] rounded-[2rem] bg-slate-200" />
          <Skeleton className="mt-6 h-7 w-56 bg-slate-200" />
          <Skeleton className="mt-2 h-4 w-72 bg-slate-200" />
        </Loading>
      ) : (
        <>
          <div className="rounded-[2rem] bg-white p-6 shadow-xl ring-1 ring-slate-200">
            <QRCodeSVG
              value={url}
              size={
                typeof window !== 'undefined'
                  ? Math.max(
                      200,
                      Math.min(
                        420,
                        window.innerWidth - 120,
                        window.innerHeight - 440
                      )
                    )
                  : 320
              }
              level="M"
              marginSize={1}
            />
          </div>
          <p className="mt-6 text-2xl font-semibold text-slate-900">
            {t('ckin.displayScan')}
          </p>
          <p className="mt-1 text-slate-500">{t('ckin.displayHint')}</p>
          <div className="mt-5 h-1.5 w-64 overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full bg-indigo-500 transition-all duration-500"
              style={{ width: `${(left / 30) * 100}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-slate-400">
            {t('ckin.displayRefresh', { n: left })}
          </p>
        </>
      )}

      <p className="mt-10 h-10 text-4xl font-semibold tabular-nums text-slate-800">
        {now > 0 &&
          clock.toLocaleTimeString('en-GB', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
          })}
      </p>
    </main>
  );
}
