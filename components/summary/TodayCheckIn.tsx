'use client';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Button } from '@nextui-org/react';
import { ScanBarcode, TickCircle, Clock } from 'iconsax-react';
import { myCheckIn, MyCheckIn } from '@/backend/checkin';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { usePhone } from '@/lib/device';

const hhmm = (t?: string) => (t ? t.slice(0, 5) : '');

/** Summary strip: today's check-in status with a shortcut to the Check in page. */
export default function TodayCheckIn() {
  const phone = usePhone();
  const { t } = useI18n();
  const [me, setMe] = useState<MyCheckIn | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    myCheckIn()
      .then((r) => setMe(r.data.payload))
      .catch(() => setFailed(true));
  }, []);
  if (failed) return null;

  const scans = me?.today || [];
  const firstIn = scans.find((s) => s.status === 'CHECK_IN');
  const lastOut = [...scans].reverse().find((s) => s.status === 'CHECK_OUT');
  const checkedIn = me?.next === 'CHECK_OUT';
  const status = !me
    ? ''
    : !scans.length
    ? t('today.notYet')
    : checkedIn
    ? t('today.in', { time: hhmm(firstIn?.time) })
    : t('today.out', { in: hhmm(firstIn?.time), out: hhmm(lastOut?.time) });

  return (
    <div
      data-testid="today-checkin"
      className="mb-2 flex flex-wrap items-center gap-3 rounded-2xl bg-white px-5 py-3 shadow-md dark:border dark:bg-transparent"
    >
      <span
        className={`flex h-10 w-10 items-center justify-center rounded-xl ${
          checkedIn
            ? 'bg-emerald-50 text-emerald-600'
            : 'bg-indigo-50 text-indigo-600'
        }`}
      >
        {checkedIn ? (
          <TickCircle size={20} color="currentColor" variant="Bold" />
        ) : (
          <Clock size={20} color="currentColor" variant="Bold" />
        )}
      </span>
      <div className="mr-auto min-w-0">
        <p className="text-xs font-medium uppercase tracking-wide text-gray-400">
          {t('today.title')}
        </p>
        <p className="text-sm font-semibold text-gray-800 dark:text-gray-100">
          {status || '…'}
        </p>
      </div>
      {phone ? (
        <Button
          as={Link}
          href="/checkin"
          size="sm"
          color="primary"
          className="bg-[#596AF4] text-white"
          startContent={<ScanBarcode size={16} color="currentColor" />}
        >
          {checkedIn ? t('today.checkOut') : t('today.checkIn')}
        </Button>
      ) : (
        // checking in is done from the phone app
        <span className="text-right text-xs text-gray-400">
          {t('device.checkInOnPhone')}
        </span>
      )}
    </div>
  );
}
