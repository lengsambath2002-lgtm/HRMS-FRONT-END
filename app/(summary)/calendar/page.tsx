'use client';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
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
  Category,
  Layer as LayerIcon,
  Refresh2,
  RowVertical,
  Video
} from 'iconsax-react';
import toast from 'react-hot-toast';
import PageShell from '@/components/layout/PageShell';
import PageHeader from '@/components/management/PageHeader';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle
} from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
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
  /** the month's events could not be loaded: shown inline with Retry */
  const [loadError, setLoadError] = useState<string | null>(null);
  /** month grid or day list; phones start on the list (the grid is too narrow there) */
  const [view, setView] = useState<'month' | 'agenda'>('month');
  /** phones: the layer toggles open in a bottom sheet */
  const [layersOpen, setLayersOpen] = useState(false);

  useEffect(() => {
    if (window.matchMedia('(max-width: 767px)').matches) setView('agenda');
  }, []);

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
    const statusText = (status?: string) => {
      if (!status) return '';
      const key = `list.status.${status}`;
      const text = t(key);
      return text === key ? status : text;
    };
    setLoadError(
      parts?.events ? null : errorMessage(failure, t('cal.loadFailed'))
    );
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
          // the status in the chosen language ("Approved"), not the raw API value ("ACCEPTED")
          sub: [l.leaveType?.name || l.leaveTypeName, statusText(l.status)]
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

  const layerList = (
    <div className="space-y-1" role="group" aria-label={t('cal.show')}>
      {LAYERS.map((l) => {
        const c = l === 'LEAVE' ? EVENT_COLORS.LEAVE : EVENT_COLORS[l];
        const on = shown.has(l);
        return (
          <button
            key={l}
            type="button"
            onClick={() => toggle(l)}
            aria-pressed={on}
            className="flex min-h-10 w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm transition-colors duration-150 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-white/5"
          >
            <span
              aria-hidden
              className="flex h-4 w-4 shrink-0 items-center justify-center rounded"
              style={{
                background: on ? c.dot : 'transparent',
                boxShadow: `inset 0 0 0 2px ${c.dot}`
              }}
            >
              {on && (
                <svg viewBox="0 0 12 12" className="h-3 w-3 text-white">
                  <path
                    d="M2.5 6.2 5 8.5l4.5-5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              )}
            </span>
            <span
              className={
                on ? 'font-medium text-foreground' : 'text-muted-foreground'
              }
            >
              {t(`cal.layer.${l}`)}
            </span>
            <span className="ml-auto text-xs tabular-nums text-muted-foreground">
              {counts[l] || 0}
            </span>
          </button>
        );
      })}
    </div>
  );

  const monthDays = days.filter((d) => d.getMonth() === month.getMonth());

  return (
    <PageShell width="full">
      <PageHeader
        icon={<Calendar size={24} variant="Bold" color="currentColor" />}
        title={t('cal.pageTitle')}
        subtitle={t('cal.pageSubtitle')}
        actions={
          <>
            {canManage && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setSyncOpen(true)}
              >
                <Refresh2 size={16} color="currentColor" />
                {t('cal.syncHolidays')}
              </Button>
            )}
            <Button
              size="sm"
              onClick={() => setDialog({ open: true, event: null, day: today })}
            >
              <Add size={18} color="currentColor" />
              {canManage ? t('cal.new') : t('cal.newMeeting')}
            </Button>
          </>
        }
      />

      {loadError && <ErrorState compact message={loadError} onRetry={load} />}

      <div className="grid gap-4 xl:grid-cols-[260px_minmax(0,1fr)] xl:gap-6">
        {/* side panel: below the calendar on phones and tablets */}
        <aside className="order-2 space-y-4 xl:order-1">
          <Card className="hidden p-4 sm:p-5 md:block">
            <h2 className="mb-3 text-xs font-semibold uppercase text-muted-foreground">
              {t('cal.show')}
            </h2>
            {layerList}
          </Card>

          <Card className="p-4 sm:p-5">
            <h2 className="mb-3 text-xs font-semibold uppercase text-muted-foreground">
              {t('cal.upcoming')}
            </h2>
            {upcoming.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {t('cal.nothingSoon')}
              </p>
            ) : (
              <ul className="space-y-1">
                {upcoming.map((i) => (
                  <li key={i.key}>
                    <button
                      type="button"
                      onClick={() => open(i)}
                      className="flex min-h-11 w-full gap-3 rounded-lg p-1.5 text-left transition-colors duration-150 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-white/5"
                    >
                      <span
                        className="flex min-w-10 shrink-0 flex-col items-center rounded-lg px-1 py-1"
                        style={{ background: i.color.bg, color: i.color.fg }}
                      >
                        <span className="text-xs font-semibold uppercase">
                          {formatDate(
                            new Date(`${i.first}T00:00`),
                            lang,
                            { month: 'short' },
                            locale
                          )}
                        </span>
                        <span className="text-sm font-bold tabular-nums">
                          {Number(i.first.slice(8))}
                        </span>
                      </span>
                      <span className="min-w-0">
                        <span className="line-clamp-2 text-sm font-medium text-foreground">
                          {i.title}
                        </span>
                        <span className="flex items-center gap-1 text-xs text-muted-foreground">
                          <span className="tabular-nums">
                            {i.time || t('cal.allDay')}
                          </span>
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
          </Card>
        </aside>

        {/* month grid or day list */}
        <Card className="order-1 overflow-hidden xl:order-2">
          <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
            <h2 className="mr-auto text-lg font-semibold capitalize text-foreground sm:mr-2">
              {formatDate(
                month,
                lang,
                { month: 'long', year: 'numeric' },
                locale
              )}
            </h2>
            <div className="flex items-center gap-1">
              <IconButton
                label={t('cal.prev')}
                icon={<ArrowLeft2 size={18} color="currentColor" />}
                onClick={() => shiftMonth(-1)}
              />
              <IconButton
                label={t('cal.next')}
                icon={<ArrowRight2 size={18} color="currentColor" />}
                onClick={() => shiftMonth(1)}
              />
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  setMonth(
                    new Date(new Date().getFullYear(), new Date().getMonth(), 1)
                  )
                }
              >
                {t('cal.today')}
              </Button>
            </div>
            <div className="flex w-full items-center gap-2 sm:ml-auto sm:w-auto">
              {/* month grid / list */}
              <div
                role="group"
                aria-label={t('cal.view')}
                className="flex flex-1 rounded-lg bg-gray-100 p-1 dark:bg-white/5 sm:flex-none"
              >
                {(
                  [
                    ['month', t('cal.viewMonth'), Category],
                    ['agenda', t('cal.viewAgenda'), RowVertical]
                  ] as const
                ).map(([v, label, Icon]) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={view === v}
                    onClick={() => setView(v)}
                    className={cn(
                      'flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      view === v
                        ? 'bg-background text-foreground shadow-sm'
                        : 'text-secondary-fg hover:text-foreground'
                    )}
                  >
                    <Icon size={16} color="currentColor" />
                    {label}
                  </button>
                ))}
              </div>
              {/* phones: the layer toggles live in a bottom sheet */}
              <Button
                size="sm"
                variant="secondary"
                className="md:hidden"
                onClick={() => setLayersOpen(true)}
                aria-haspopup="dialog"
              >
                <LayerIcon size={16} color="currentColor" />
                {t('cal.layers')}
                {shown.size < LAYERS.length && (
                  <Badge tone="brand">
                    {shown.size}/{LAYERS.length}
                  </Badge>
                )}
              </Button>
            </div>
          </div>

          {view === 'agenda' ? (
            <AgendaList
              days={monthDays}
              onDay={onDay}
              today={today}
              lang={lang}
              locale={locale}
              loading={loading}
              onOpen={open}
              t={t}
            />
          ) : (
            <div className="overflow-x-auto">
              <div className="min-w-[20rem]">
                <div className="grid grid-cols-7 border-b border-border text-center text-xs font-semibold uppercase text-muted-foreground">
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
                      className={cn(
                        'relative grid grid-cols-7',
                        w && 'border-t border-border'
                      )}
                    >
                      {week.map((d, c) => {
                        const idx = w * 7 + c;
                        const key = keys[c];
                        const inMonth = d.getMonth() === month.getMonth();
                        const weekend = d.getDay() === 0 || d.getDay() === 6;
                        const list = onDay(key);
                        const holiday = list.some((i) => i.layer === 'HOLIDAY');
                        const dayLabel = t('cal.addOn', {
                          date: formatDate(
                            d,
                            lang,
                            { day: 'numeric', month: 'long', year: 'numeric' },
                            locale
                          )
                        });
                        const num = cn(
                          'flex h-7 min-w-7 items-center justify-center rounded-full px-1 text-xs tabular-nums',
                          key === today
                            ? 'bg-primary font-semibold text-primary-foreground'
                            : inMonth
                            ? 'font-medium text-foreground'
                            : 'text-muted-foreground'
                        );
                        return (
                          <div
                            key={key}
                            className={cn(
                              'group relative min-h-[124px] border-border p-1 sm:p-1.5',
                              idx % 7 && 'border-l',
                              holiday
                                ? 'bg-red-50/60 dark:bg-red-500/5'
                                : weekend
                                ? 'bg-gray-50/70 dark:bg-white/[0.02]'
                                : ''
                            )}
                          >
                            <div className="mb-1 flex items-center justify-between">
                              {/* below xl: tap the day number to add (40px hit area) */}
                              <button
                                type="button"
                                aria-label={dayLabel}
                                onClick={() =>
                                  setDialog({
                                    open: true,
                                    event: null,
                                    day: key
                                  })
                                }
                                className={cn(
                                  num,
                                  'relative after:absolute after:-inset-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring xl:hidden'
                                )}
                              >
                                {d.getDate()}
                              </button>
                              <span className={cn(num, 'hidden xl:flex')}>
                                {d.getDate()}
                              </span>
                              {/* xl and up: an add button on hover or keyboard focus */}
                              <button
                                type="button"
                                aria-label={dayLabel}
                                onClick={() =>
                                  setDialog({
                                    open: true,
                                    event: null,
                                    day: key
                                  })
                                }
                                className="relative hidden h-7 w-7 items-center justify-center rounded-lg text-secondary-fg opacity-0 transition-opacity duration-150 after:absolute after:-inset-1.5 hover:bg-gray-100 hover:text-primary-text focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group-hover:opacity-100 dark:hover:bg-white/5 xl:flex"
                              >
                                <Add size={18} color="currentColor" />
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
                      <div className="pointer-events-none absolute inset-x-0 top-[36px] grid grid-cols-7 gap-y-0.5">
                        {bars.map((b) => {
                          const style = {
                            gridColumn: `${b.start + 1} / ${b.end + 2}`,
                            gridRow: b.lane + 1,
                            background: b.item.color.bg,
                            color: b.item.color.fg
                          };
                          const cls = cn(
                            'pointer-events-auto flex min-w-0 items-center gap-1 px-1.5 py-0.5 text-left text-xs font-medium',
                            b.fromPrev
                              ? 'rounded-l-none'
                              : 'ml-1 rounded-l sm:ml-1.5',
                            b.toNext
                              ? 'rounded-r-none'
                              : 'mr-1 rounded-r sm:mr-1.5'
                          );
                          const title = [b.item.title, b.item.sub]
                            .filter(Boolean)
                            .join(' — ');
                          const body = (
                            <>
                              {b.item.time && (
                                <span className="hidden shrink-0 tabular-nums opacity-80 sm:inline">
                                  {b.item.time}
                                </span>
                              )}
                              <span className="truncate">{b.item.title}</span>
                            </>
                          );
                          // only calendar events open; leave and public holidays are read-only
                          return b.item.event ? (
                            <button
                              key={b.item.key}
                              type="button"
                              onClick={() => open(b.item)}
                              title={title}
                              className={cn(
                                cls,
                                'cursor-pointer hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
                              )}
                              style={style}
                            >
                              {body}
                            </button>
                          ) : (
                            <div
                              key={b.item.key}
                              title={title}
                              className={cls}
                              style={style}
                            >
                              {body}
                            </div>
                          );
                        })}
                        {hidden.map(
                          (n, c) =>
                            n > 0 && (
                              <div
                                key={`more-${keys[c]}`}
                                className="pointer-events-auto px-1 sm:px-1.5"
                                style={{
                                  gridColumn: c + 1,
                                  gridRow: MAX_LANES + 1
                                }}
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
              </div>
            </div>
          )}
        </Card>
      </div>

      <Sheet open={layersOpen} onOpenChange={setLayersOpen}>
        <SheetContent side="bottom">
          <SheetHeader>
            <SheetTitle>{t('cal.show')}</SheetTitle>
          </SheetHeader>
          {layerList}
        </SheetContent>
      </Sheet>

      <EventDialog
        open={dialog.open}
        event={dialog.event}
        day={dialog.day}
        directory={directory}
        onClose={() => setDialog((s) => ({ ...s, open: false }))}
        onSaved={load}
      />

      <Modal
        isOpen={syncOpen}
        onClose={() => setSyncOpen(false)}
        size="sm"
        placement="auto"
        scrollBehavior="inside"
      >
        <ModalContent>
          <ModalHeader>{t('cal.syncHolidays')}</ModalHeader>
          <ModalBody className="gap-4">
            <p className="text-sm text-muted-foreground">{t('cal.syncHint')}</p>
            <Select
              label={t('cal.year')}
              variant="bordered"
              labelPlacement="outside"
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
            <Button variant="secondary" onClick={() => setSyncOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button loading={syncing} onClick={sync}>
              {t('cal.sync')}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </PageShell>
  );
}

/** Phone-first view: the shown month as a list of days that have something on them. */
function AgendaList({
  days,
  onDay,
  today,
  lang,
  locale,
  loading,
  onOpen,
  t
}: {
  days: Date[];
  onDay: (d: string) => Item[];
  today: string;
  lang: string;
  locale: string;
  loading: boolean;
  onOpen: (i: Item) => void;
  t: (k: string, v?: Record<string, any>) => string;
}) {
  const withItems = days
    .map((d) => ({ d, key: ymd(d), list: onDay(ymd(d)) }))
    .filter((x) => x.list.length > 0);
  if (loading && withItems.length === 0) {
    return (
      <div className="space-y-4 p-4" aria-busy>
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="space-y-2">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-11 w-full rounded-lg" />
          </div>
        ))}
      </div>
    );
  }
  if (withItems.length === 0) {
    return (
      <div className="p-4">
        <EmptyState
          icon={<Calendar size={40} color="currentColor" />}
          title={t('cal.agendaEmpty')}
        />
      </div>
    );
  }
  return (
    <ol className="divide-y divide-border">
      {withItems.map(({ d, key, list }) => (
        <li key={key} className="px-4 py-3">
          <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-foreground">
            {formatDate(
              d,
              lang as any,
              { weekday: 'long', day: 'numeric', month: 'long' },
              locale
            )}
            {key === today && <Badge tone="brand">{t('cal.today')}</Badge>}
          </h3>
          <ul className="space-y-1.5">
            {list.map((i) => {
              const inner = (
                <>
                  <span
                    aria-hidden
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ background: i.color.dot }}
                  />
                  <span className="w-14 shrink-0 text-xs tabular-nums text-muted-foreground">
                    {i.time || t('cal.allDay')}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 text-sm font-medium text-foreground">
                      {i.title}
                    </span>
                    {(i.sub || i.layer) && (
                      <span className="block text-xs text-muted-foreground">
                        {i.sub || t(`cal.type.${i.layer}`)}
                      </span>
                    )}
                  </span>
                  {i.event?.meetingLink && (
                    <Video
                      size={16}
                      color="currentColor"
                      className="shrink-0 text-muted-foreground"
                    />
                  )}
                </>
              );
              const cls =
                'flex min-h-11 w-full items-center gap-3 rounded-lg border border-border px-3 py-2 text-left';
              return (
                <li key={i.key}>
                  {i.event ? (
                    <button
                      type="button"
                      onClick={() => onOpen(i)}
                      className={cn(
                        cls,
                        'transition-colors duration-150 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-white/5'
                      )}
                    >
                      {inner}
                    </button>
                  ) : (
                    <div className={cls}>{inner}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </li>
      ))}
    </ol>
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
        className="w-full rounded px-1.5 text-left text-xs font-medium text-secondary-fg hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-white/5"
      >
        {label}
      </button>
      <Modal
        isOpen={open}
        onClose={() => setOpen(false)}
        size="sm"
        placement="auto"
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
          <ModalBody className="gap-2 pb-5">
            {items.map((i) => {
              const inner = (
                <>
                  {i.time && (
                    <span className="text-xs tabular-nums opacity-80">
                      {i.time}
                    </span>
                  )}
                  <span className="min-w-0 flex-1 font-medium">{i.title}</span>
                  {i.sub && (
                    <span className="shrink-0 text-xs opacity-80">{i.sub}</span>
                  )}
                </>
              );
              const cls =
                'flex min-h-10 items-center gap-2 rounded-lg px-3 py-2 text-left text-sm';
              const style = { background: i.color.bg, color: i.color.fg };
              // leave and public holidays are read-only: not buttons
              return i.event ? (
                <button
                  key={i.key}
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onOpen(i);
                  }}
                  className={cn(
                    cls,
                    'hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
                  )}
                  style={style}
                >
                  {inner}
                </button>
              ) : (
                <div key={i.key} className={cls} style={style}>
                  {inner}
                </div>
              );
            })}
          </ModalBody>
        </ModalContent>
      </Modal>
    </>
  );
}
