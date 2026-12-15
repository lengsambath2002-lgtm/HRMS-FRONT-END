'use client';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Button,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Select,
  SelectItem
} from '@nextui-org/react';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Add,
  ArrowLeft2,
  ArrowRight2,
  Calendar,
  Refresh2,
  Video
} from 'iconsax-react';
import toast from 'react-hot-toast';
import PageHeader from '@/components/management/PageHeader';
import EventDialog from '@/features/calendar/components/EventDialog';
import {
  calendarDirectory,
  CalendarEvent,
  calendarOverview,
  Directory,
  EVENT_COLORS
} from '@/features/calendar/api/calendar';
import { syncPublicHoliday } from '@/features/calendar/api/publicHoliday';
import { errorMessage } from '@/features/employees/api/management';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { formatDate } from '@/lib/i18n/tableKm';
import { holidayName } from '@/lib/i18n/holidayNames';

type Layer = 'MEETING' | 'EVENT' | 'HOLIDAY' | 'LEAVE';
const LAYERS: Layer[] = ['MEETING', 'EVENT', 'HOLIDAY', 'LEAVE'];

/** One thing drawn on the grid: a company calendar event, a public holiday or someone's leave. */
type Item = {
  key: string;
  layer: Layer;
  title: string;
  /** first and last day, yyyy-MM-dd */
  first: string;
  last: string;
  time?: string;
  color: { bg: string; fg: string; dot: string };
  event?: CalendarEvent;
  sub?: string;
};

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hm = (iso: string) => iso.slice(11, 16);
const dayBefore = (iso: string) => {
  const d = new Date(`${iso.slice(0, 10)}T00:00`);
  d.setDate(d.getDate() - 1);
  return ymd(d);
};

/**
 * The company calendar for everyone: meetings, company events, company and public holidays, and who
 * is on leave. HR (calendar permission) also adds company events and holidays and syncs public ones.
 */
export default function CalendarPage() {
  const { t, lang } = useI18n() as any;
  const locale = lang === 'km' ? 'km-KH' : 'en-GB';
  const today = ymd(new Date());
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(false);
  const [shown, setShown] = useState<Set<Layer>>(new Set(LAYERS));
  const [directory, setDirectory] = useState<Directory | null>(null);
  const [dialog, setDialog] = useState<{
    open: boolean;
    event: CalendarEvent | null;
    day: string;
  }>({ open: false, event: null, day: today });
  const [syncOpen, setSyncOpen] = useState(false);
  const [syncYear, setSyncYear] = useState(String(new Date().getFullYear()));
  const [syncing, setSyncing] = useState(false);

  // ?date=yyyy-MM-dd (or ?start=) opens the month of that day, e.g. from the announcements list.
  // Read once on mount from the URL, so the page needs no Suspense boundary for useSearchParams.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const v = q.get('date') || q.get('start') || '';
    const m = /^(\d{4})-(\d{2})(?:-\d{2})?$/.exec(v);
    if (m) setMonth(new Date(Number(m[1]), Number(m[2]) - 1, 1));
  }, []);

  // 6 weeks starting on the Monday on or before the 1st
  const days = useMemo(() => {
    const start = new Date(month);
    start.setDate(1 - ((start.getDay() + 6) % 7));
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [month]);
  const from = ymd(days[0]);
  const lastShown = ymd(days[41]);

  useEffect(() => {
    calendarDirectory()
      .then((r) => setDirectory(r.data?.payload || null))
      .catch(() => setDirectory(null));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    // events, holidays and team leave of the shown weeks in one GET /v1/calendar (from and
    // lastShown inclusive); a part that failed on the server is null
    let parts: {
      events: CalendarEvent[] | null;
      holidays: any[] | null;
      teamLeave: any[] | null;
    } | null = null;
    let failure: unknown = null;
    try {
      parts = (await calendarOverview(from, lastShown)).data?.payload ?? null;
    } catch (e) {
      failure = e;
    }
    const out: Item[] = [];
    if (parts?.events) {
      for (const e of parts.events) {
        out.push({
          key: `e${e.id}`,
          layer: e.type,
          title: e.title,
          first: e.start.slice(0, 10),
          last: e.allDay ? dayBefore(e.end) : e.end.slice(0, 10),
          time: e.allDay ? undefined : hm(e.start),
          color: EVENT_COLORS[e.type],
          event: e
        });
      }
    } else {
      toast.error(errorMessage(failure, t('cal.loadFailed')));
    }
    if (parts?.holidays) {
      for (const h of parts.holidays) {
        const date = String(h.date ?? h.start_date ?? '').slice(0, 10);
        if (!date) continue;
        out.push({
          key: `h${h.id ?? date}`,
          layer: 'HOLIDAY',
          title:
            holidayName(h.name || h.description || '', lang) ||
            t('cal.publicHoliday'),
          first: date,
          last: date,
          color: EVENT_COLORS.PUBLIC_HOLIDAY,
          sub: t('cal.publicHoliday')
        });
      }
    }
    if (parts?.teamLeave) {
      for (const l of parts.teamLeave) {
        if (!l?.startDate) continue;
        out.push({
          key: `l${l.id ?? `${l.user?.id}-${l.startDate}`}`,
          layer: 'LEAVE',
          title: l.user?.fullName || l.user?.name || t('cal.type.LEAVE'),
          first: String(l.startDate).slice(0, 10),
          last: String(l.endDate || l.startDate).slice(0, 10),
          color: EVENT_COLORS.LEAVE,
          sub: [l.leaveType?.name || l.leaveTypeName, l.status]
            .filter(Boolean)
            .join(' · ')
        });
      }
    }
    out.sort(
      (a, b) =>
        (a.time ? 1 : 0) - (b.time ? 1 : 0) ||
        (a.time || '').localeCompare(b.time || '') ||
        a.title.localeCompare(b.title)
    );
    setItems(out);
    setLoading(false);
  }, [from, lastShown, t, lang]);

  useEffect(() => {
    load();
  }, [load]);

  const visible = items.filter((i) => shown.has(i.layer));
  const onDay = (d: string) =>
    visible.filter((i) => i.first <= d && d <= i.last);
  const counts = LAYERS.reduce(
    (m, l) => ({ ...m, [l]: items.filter((i) => i.layer === l).length }),
    {} as Record<Layer, number>
  );

  const upcoming = useMemo(() => {
    const end = new Date();
    end.setDate(end.getDate() + 14);
    const until = ymd(end);
    return items
      .filter(
        (i) =>
          i.event &&
          i.last >= today &&
          i.first <= until &&
          (i.layer === 'MEETING' || i.layer === 'EVENT')
      )
      .sort(
        (a, b) =>
          a.first.localeCompare(b.first) ||
          (a.time || '').localeCompare(b.time || '')
      )
      .slice(0, 8);
  }, [items, today]);

  const toggle = (l: Layer) =>
    setShown((s) => {
      const n = new Set(s);
      n.has(l) ? n.delete(l) : n.add(l);
      return n;
    });

  const open = (item: Item) => {
    if (item.event)
      setDialog({ open: true, event: item.event, day: item.first });
  };
  const shiftMonth = (n: number) =>
    setMonth((m) => new Date(m.getFullYear(), m.getMonth() + n, 1));

  const sync = async () => {
    setSyncing(true);
    try {
      const r = await syncPublicHoliday(Number(syncYear));
      toast.success(r?.data?.message || t('cal.saved'));
      setSyncOpen(false);
      setMonth(new Date(Number(syncYear), month.getMonth(), 1));
      load();
    } catch (e) {
      toast.error(errorMessage(e, t('cal.syncFailed')));
    } finally {
      setSyncing(false);
    }
  };

  const weekdays = Array.from({ length: 7 }, (_, i) =>
    formatDate(new Date(2024, 0, 1 + i), lang, { weekday: 'short' }, locale)
  );
  const canManage = !!directory?.canManage;

  return (
    <div className="h-full overflow-y-auto px-5 py-5">
      <PageHeader
        icon={<Calendar size="24" variant="Bold" color="#596AF4" />}
        title={t('cal.pageTitle')}
        subtitle={t('cal.pageSubtitle')}
        actions={
          <>
            {canManage && (
              <Button
                size="sm"
                variant="flat"
                startContent={<Refresh2 size={16} color="currentColor" />}
                onPress={() => setSyncOpen(true)}
              >
                {t('cal.syncHolidays')}
              </Button>
            )}
            <Button
              size="sm"
              color="primary"
              className="bg-indigo-600"
              startContent={<Add size={18} color="currentColor" />}
              onPress={() => setDialog({ open: true, event: null, day: today })}
            >
              {canManage ? t('cal.new') : t('cal.newMeeting')}
            </Button>
          </>
        }
      />

      <div className="grid gap-4 xl:grid-cols-[260px_minmax(0,1fr)]">
        {/* side panel */}
        <aside className="space-y-4">
          <section className="rounded-2xl border border-gray-100 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500">
              {t('cal.show')}
            </h2>
            <div className="space-y-1">
              {LAYERS.map((l) => {
                const c = l === 'LEAVE' ? EVENT_COLORS.LEAVE : EVENT_COLORS[l];
                const on = shown.has(l);
                return (
                  <button
                    key={l}
                    type="button"
                    onClick={() => toggle(l)}
                    aria-pressed={on}
                    className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-gray-50 dark:hover:bg-gray-800"
                  >
                    <span
                      className="flex h-4 w-4 items-center justify-center rounded"
                      style={{
                        background: on ? c.dot : 'transparent',
                        boxShadow: `inset 0 0 0 2px ${c.dot}`
                      }}
                    >
                      {on && (
                        <span className="text-[11px] font-bold leading-none text-white">
                          ✓
                        </span>
                      )}
                    </span>
                    <span className={on ? '' : 'text-gray-400'}>
                      {t(`cal.layer.${l}`)}
                    </span>
                    <span className="ml-auto text-xs text-gray-400">
                      {counts[l] || 0}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="rounded-2xl border border-gray-100 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500">
              {t('cal.upcoming')}
            </h2>
            {upcoming.length === 0 ? (
              <p className="text-sm text-gray-400">{t('cal.nothingSoon')}</p>
            ) : (
              <ul className="space-y-2">
                {upcoming.map((i) => (
                  <li key={i.key}>
                    <button
                      type="button"
                      onClick={() => open(i)}
                      className="flex w-full gap-3 rounded-lg p-1.5 text-left hover:bg-gray-50 dark:hover:bg-gray-800"
                    >
                      <span
                        className="flex w-10 shrink-0 flex-col items-center rounded-lg py-1"
                        style={{ background: i.color.bg, color: i.color.fg }}
                      >
                        <span className="text-[11px] font-semibold uppercase">
                          {formatDate(
                            new Date(`${i.first}T00:00`),
                            lang,
                            { month: 'short' },
                            locale
                          )}
                        </span>
                        <span className="text-sm font-bold leading-none">
                          {Number(i.first.slice(8))}
                        </span>
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">
                          {i.title}
                        </span>
                        <span className="flex items-center gap-1 text-xs text-gray-500">
                          {i.time || t('cal.allDay')}
                          {i.event?.meetingLink && (
                            <Video size={12} color="currentColor" />
                          )}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>

        {/* month */}
        <section className="overflow-hidden rounded-2xl border border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-900">
          <div className="flex flex-wrap items-center gap-2 border-b border-gray-100 px-4 py-3 dark:border-gray-800">
            <h2 className="mr-2 text-lg font-semibold capitalize">
              {formatDate(
                month,
                lang,
                { month: 'long', year: 'numeric' },
                locale
              )}
            </h2>
            <Button
              isIconOnly
              size="sm"
              variant="light"
              aria-label={t('cal.prev')}
              onPress={() => shiftMonth(-1)}
            >
              <ArrowLeft2 size={16} color="currentColor" />
            </Button>
            <Button
              isIconOnly
              size="sm"
              variant="light"
              aria-label={t('cal.next')}
              onPress={() => shiftMonth(1)}
            >
              <ArrowRight2 size={16} color="currentColor" />
            </Button>
            <Button
              size="sm"
              variant="flat"
              onPress={() =>
                setMonth(
                  new Date(new Date().getFullYear(), new Date().getMonth(), 1)
                )
              }
            >
              {t('cal.today')}
            </Button>
          </div>
          <div className="grid grid-cols-7 border-b border-gray-100 text-center text-[11px] font-semibold uppercase text-gray-500 dark:border-gray-800">
            {weekdays.map((w) => (
              <div key={w} className="py-2">
                {w}
              </div>
            ))}
          </div>
          {Array.from({ length: 6 }, (_, w) => {
            const week = days.slice(w * 7, w * 7 + 7);
            const keys = week.map(ymd);
            const { bars, hidden } = layoutWeek(visible, keys);
            return (
              <div
                key={keys[0]}
                className={`relative grid grid-cols-7 ${
                  w ? 'border-t border-gray-100 dark:border-gray-800' : ''
                }`}
              >
                {week.map((d, c) => {
                  const idx = w * 7 + c;
                  const key = keys[c];
                  const inMonth = d.getMonth() === month.getMonth();
                  const weekend = d.getDay() === 0 || d.getDay() === 6;
                  const list = onDay(key);
                  const holiday = list.some((i) => i.layer === 'HOLIDAY');
                  return (
                    <div
                      key={key}
                      className={`group relative min-h-[124px] border-gray-100 p-1.5 dark:border-gray-800 ${
                        idx % 7 ? 'border-l' : ''
                      } ${
                        holiday
                          ? 'bg-red-50/40 dark:bg-red-500/5'
                          : weekend
                          ? 'bg-gray-50/70 dark:bg-gray-800/30'
                          : ''
                      }`}
                    >
                      <div className="mb-1 flex items-center justify-between">
                        <span
                          className={`flex h-6 min-w-[24px] items-center justify-center rounded-full px-1 text-xs ${
                            key === today
                              ? 'bg-indigo-600 font-semibold text-white'
                              : inMonth
                              ? 'text-gray-700 dark:text-gray-200'
                              : 'text-gray-300 dark:text-gray-600'
                          }`}
                        >
                          {d.getDate()}
                        </span>
                        <button
                          type="button"
                          aria-label={t('cal.addOn', { date: key })}
                          onClick={() =>
                            setDialog({ open: true, event: null, day: key })
                          }
                          className="rounded p-0.5 text-gray-400 opacity-0 transition hover:bg-gray-100 hover:text-indigo-600 focus:opacity-100 group-hover:opacity-100 dark:hover:bg-gray-800"
                        >
                          <Add size={14} color="currentColor" />
                        </button>
                      </div>
                      {/* events still loading: a placeholder bar on some days */}
                      {loading && list.length === 0 && idx % 3 === 1 && (
                        <Skeleton className="h-5 w-4/5 rounded" />
                      )}
                    </div>
                  );
                })}
                {/* items as bars over the week: one bar from the first to the last day */}
                <div className="pointer-events-none absolute inset-x-0 top-[34px] grid grid-cols-7 gap-y-0.5">
                  {bars.map((b) => (
                    <button
                      key={b.item.key}
                      type="button"
                      onClick={() => open(b.item)}
                      title={[b.item.title, b.item.sub]
                        .filter(Boolean)
                        .join(' — ')}
                      className={`pointer-events-auto flex min-w-0 items-center gap-1 px-1.5 py-0.5 text-left text-[11px] font-medium ${
                        b.fromPrev ? 'rounded-l-none' : 'ml-1.5 rounded-l'
                      } ${b.toNext ? 'rounded-r-none' : 'mr-1.5 rounded-r'} ${
                        b.item.event
                          ? 'cursor-pointer hover:brightness-95'
                          : 'cursor-default'
                      }`}
                      style={{
                        gridColumn: `${b.start + 1} / ${b.end + 2}`,
                        gridRow: b.lane + 1,
                        background: b.item.color.bg,
                        color: b.item.color.fg
                      }}
                    >
                      {b.item.time && (
                        <span className="shrink-0 opacity-70">
                          {b.item.time}
                        </span>
                      )}
                      <span className="truncate">{b.item.title}</span>
                    </button>
                  ))}
                  {hidden.map(
                    (n, c) =>
                      n > 0 && (
                        <div
                          key={`more-${keys[c]}`}
                          className="pointer-events-auto px-1.5"
                          style={{ gridColumn: c + 1, gridRow: MAX_LANES + 1 }}
                        >
                          <DayMore
                            items={onDay(keys[c])}
                            date={week[c]}
                            locale={locale}
                            onOpen={open}
                            label={t('cal.more', { n })}
                          />
                        </div>
                      )
                  )}
                </div>
              </div>
            );
          })}
        </section>
      </div>

      <EventDialog
        open={dialog.open}
        event={dialog.event}
        day={dialog.day}
        directory={directory}
        onClose={() => setDialog((s) => ({ ...s, open: false }))}
        onSaved={load}
      />

      <Modal isOpen={syncOpen} onClose={() => setSyncOpen(false)} size="sm">
        <ModalContent>
          <ModalHeader>{t('cal.syncHolidays')}</ModalHeader>
          <ModalBody>
            <p className="text-sm text-gray-500">{t('cal.syncHint')}</p>
            <Select
              label={t('cal.year')}
              selectedKeys={new Set([syncYear])}
              onSelectionChange={(k) => {
                const v = Array.from(k)[0];
                if (v) setSyncYear(String(v));
              }}
            >
              {[-1, 0, 1, 2].map((n) => {
                const y = String(new Date().getFullYear() + n);
                return <SelectItem key={y}>{y}</SelectItem>;
              })}
            </Select>
          </ModalBody>
          <ModalFooter>
            <Button variant="light" onPress={() => setSyncOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              color="primary"
              className="bg-indigo-600"
              isLoading={syncing}
              onPress={sync}
            >
              {t('cal.sync')}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  );
}

/** Bars shown per day before the rest go into "+N more". */
const MAX_LANES = 3;

type Bar = {
  item: Item;
  /** first and last column (0 = Monday) of the bar in this week */
  start: number;
  end: number;
  lane: number;
  /** the item began before this week / goes on after it */
  fromPrev: boolean;
  toNext: boolean;
};

/**
 * Lays one week's items out as bars: an item over several days is one bar, put in the first row
 * (lane) that is free for all its days. Items that do not fit in MAX_LANES are counted per day.
 */
function layoutWeek(items: Item[], keys: string[]) {
  const from = keys[0];
  const to = keys[6];
  const laneEnds: number[] = [];
  const bars: Bar[] = [];
  const hidden = Array(7).fill(0) as number[];
  const segs = items
    .filter((i) => i.first <= to && i.last >= from && i.first <= i.last)
    .map((i) => ({
      item: i,
      start: i.first < from ? 0 : keys.indexOf(i.first),
      end: i.last > to ? 6 : keys.indexOf(i.last),
      fromPrev: i.first < from,
      toNext: i.last > to
    }))
    // earlier first, then longer first; the sort is stable, so ties keep the items' order
    .sort((a, b) => a.start - b.start || b.end - b.start - (a.end - a.start));
  for (const s of segs) {
    let lane = laneEnds.findIndex((e) => e < s.start);
    if (lane < 0) lane = laneEnds.length;
    laneEnds[lane] = s.end;
    if (lane < MAX_LANES) bars.push({ ...s, lane });
    else for (let c = s.start; c <= s.end; c++) hidden[c]++;
  }
  return { bars, hidden };
}

/** "+N more" that lists the whole day. */
function DayMore({
  items,
  date,
  locale,
  onOpen,
  label
}: {
  items: Item[];
  date: Date;
  locale: string;
  onOpen: (i: Item) => void;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full rounded px-1.5 text-left text-[11px] font-medium text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
      >
        {label}
      </button>
      <Modal
        isOpen={open}
        onClose={() => setOpen(false)}
        size="sm"
        scrollBehavior="inside"
      >
        <ModalContent>
          <ModalHeader>
            {formatDate(
              date,
              locale === 'km-KH' ? 'km' : 'en',
              { weekday: 'long', day: 'numeric', month: 'long' },
              locale
            )}
          </ModalHeader>
          <ModalBody className="pb-5">
            {items.map((i) => (
              <button
                key={i.key}
                type="button"
                onClick={() => {
                  if (!i.event) return;
                  setOpen(false);
                  onOpen(i);
                }}
                className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm"
                style={{ background: i.color.bg, color: i.color.fg }}
              >
                {i.time && <span className="text-xs opacity-70">{i.time}</span>}
                <span className="truncate font-medium">{i.title}</span>
                {i.sub && (
                  <span className="ml-auto shrink-0 text-[11px] opacity-70">
                    {i.sub}
                  </span>
                )}
              </button>
            ))}
          </ModalBody>
        </ModalContent>
      </Modal>
    </>
  );
}
