'use client';
/**
 * My profile (self-service), split the way most HR systems do it:
 * - contact details: the employee changes them directly;
 * - personal details: the employee sends a change request, HR approves or rejects it;
 * - job details: managed by HR, read-only here.
 */
import { patchStoredSession } from '@/lib/sessionUpdate';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Camera, Edit2, Profile } from 'iconsax-react';
import PageHeader from '@/components/management/PageHeader';
import {
  getMyProfile,
  MyProfile as MyProfileData,
  ProfileChange,
  requestProfileChange,
  saveMyContact,
  withdrawProfileChange
} from '@/features/profile/api/profile';
import { buildFileUrl, uploadFile } from '@/lib/api/files';
import { shrinkImage } from '@/lib/shrinkImage';
import { errorMessage } from '@/features/employees/api/management';
import { confirmAction } from '@/components/ui/confirm';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { DetailSkeleton } from '@/components/ui/skeletons';
import { fmtDay } from '@/lib/listFormat';

const CONTACT = [
  'phone',
  'address',
  'emergencyContactName',
  'emergencyContactPhone'
] as const;
const PERSONAL = [
  'fullName',
  'khmerName',
  'koreanName',
  'gender',
  'dateOfBirth',
  'email',
  'edu',
  'topikLevel'
] as const;
const JOB = [
  'position',
  'department',
  'internalId',
  'hiredDate',
  'jobType',
  'contract'
] as const;
const TOPIK = [
  'LEVEL_1',
  'LEVEL_2',
  'LEVEL_3',
  'LEVEL_4',
  'LEVEL_5',
  'LEVEL_6'
];

const input =
  'h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-800 focus:border-indigo-400 focus:outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100';

export default function MyProfile() {
  const { t, lang } = useI18n();
  const [data, setData] = useState<MyProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [editContact, setEditContact] = useState(false);
  const [contact, setContact] = useState<Record<string, string>>({});
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const r: any = await getMyProfile();
      setData(r.data.payload);
    } catch (e) {
      toast.error(t('list.loadFailed', { msg: errorMessage(e) }));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    load();
  }, [load]);

  const p = data?.profile ?? {};
  const pending = (field: string) =>
    data?.changes.find((c) => c.field === field && c.status === 'PENDING');
  const label = (f: string) => t(`profile.f.${f}`);
  const show = (f: string, v: any) => {
    if (v === null || v === undefined || v === '') return '—';
    if (f === 'dateOfBirth' || f === 'hiredDate')
      return fmtDay(String(v), lang);
    if (f === 'topikLevel') return String(v).replace('LEVEL_', 'TOPIK ');
    return String(v);
  };

  const startContact = () => {
    const c: Record<string, string> = {};
    CONTACT.forEach((f) => (c[f] = p[f] ?? ''));
    setContact(c);
    setEditContact(true);
  };

  const saveContact = async () => {
    setBusy(true);
    try {
      const r: any = await saveMyContact(contact);
      setData(r.data.payload);
      setEditContact(false);
      toast.success(t('profile.saved'));
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const changePhoto = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/'))
      return toast.error(t('profile.photoType'));
    if (file.size > 5 * 1024 * 1024) return toast.error(t('profile.photoSize'));
    setBusy(true);
    try {
      // shown at avatar size on every page: send a small copy, not the original
      const { filename } = await uploadFile(await shrinkImage(file));
      const r: any = await saveMyContact({
        profilePhoto: buildFileUrl(filename)
      });
      setData(r.data.payload);
      // the header shows the photo from the stored session: update it too
      patchStoredSession({
        prfl_PHTG: r.data.payload?.profile?.profilePhoto || null
      });
      toast.success(t('profile.photoSaved'));
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const withdraw = async (c: ProfileChange) => {
    if (!(await confirmAction(t('profile.withdrawConfirm')))) return;
    try {
      const r: any = await withdrawProfileChange(c.id);
      setData(r.data.payload);
      toast.success(t('profile.withdrawn'));
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  if (loading)
    return (
      <div className="h-full overflow-hidden px-4 py-5 sm:px-5">
        <DetailSkeleton lines={8} />
      </div>
    );

  const history = (data?.changes ?? [])
    .filter((c) => c.status !== 'PENDING')
    .slice(0, 10);

  return (
    <div className="h-full overflow-y-auto px-4 py-5 sm:px-5">
      <PageHeader
        icon={<Profile size={22} color="#596AF4" variant="Bold" />}
        title={t('profile.title')}
        subtitle={t('profile.subtitle')}
      />

      <div className="mx-auto max-w-3xl space-y-4">
        {/* who */}
        <section className="flex items-center gap-4 rounded-2xl border border-gray-100 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
          <div className="relative shrink-0">
            {p.profilePhoto ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={p.profilePhoto}
                alt=""
                className="h-20 w-20 rounded-full object-cover"
              />
            ) : (
              <div className="flex h-20 w-20 items-center justify-center rounded-full bg-indigo-50 text-2xl font-semibold text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
                {(p.fullName || p.name || '?').slice(0, 1)}
              </div>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => fileRef.current?.click()}
              aria-label={t('profile.changePhoto')}
              className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full bg-indigo-600 text-white shadow"
            >
              <Camera size={16} color="currentColor" />
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => changePhoto(e.target.files?.[0])}
            />
          </div>
          <div className="min-w-0">
            <div className="truncate text-lg font-semibold text-gray-900 dark:text-white">
              {p.fullName || p.name}
            </div>
            <div className="truncate text-sm text-gray-500">
              {[p.position, p.department].filter(Boolean).join(' · ')}
            </div>
            <div className="truncate text-xs text-gray-400">{p.loginId}</div>
          </div>
        </section>

        {/* contact: self-service */}
        <Section
          title={t('profile.contactTitle')}
          hint={t('profile.contactHint')}
          action={
            !editContact && (
              <button
                type="button"
                onClick={startContact}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-sm font-medium text-indigo-600"
              >
                <Edit2 size={15} color="currentColor" />
                {t('common.edit')}
              </button>
            )
          }
        >
          {editContact ? (
            <div className="space-y-3">
              {CONTACT.map((f) => (
                <label key={f} className="block">
                  <span className="mb-1 block text-xs font-medium text-gray-500">
                    {label(f)}
                  </span>
                  {f === 'address' ? (
                    <textarea
                      value={contact[f]}
                      maxLength={300}
                      onChange={(e) =>
                        setContact({ ...contact, [f]: e.target.value })
                      }
                      className={`${input} h-20 py-2`}
                    />
                  ) : (
                    <input
                      value={contact[f]}
                      inputMode={
                        f.toLowerCase().includes('phone') ? 'tel' : undefined
                      }
                      maxLength={f.toLowerCase().includes('phone') ? 40 : 120}
                      onChange={(e) =>
                        setContact({ ...contact, [f]: e.target.value })
                      }
                      className={input}
                    />
                  )}
                </label>
              ))}
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditContact(false)}
                  className="rounded-xl border border-gray-200 px-4 py-2 text-sm dark:border-gray-700"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={saveContact}
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                >
                  {t('common.save')}
                </button>
              </div>
            </div>
          ) : (
            <Rows fields={CONTACT} label={label} value={(f) => show(f, p[f])} />
          )}
        </Section>

        {/* personal: HR confirms */}
        <Section
          title={t('profile.personalTitle')}
          hint={t('profile.personalHint')}
          action={
            <button
              type="button"
              onClick={() => setAsking(true)}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-sm font-medium text-indigo-600"
            >
              <Edit2 size={15} color="currentColor" />
              {t('profile.requestChange')}
            </button>
          }
        >
          <dl className="divide-y divide-gray-50 dark:divide-gray-800">
            {PERSONAL.map((f) => {
              const c = pending(f);
              return (
                <div
                  key={f}
                  className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 py-2.5 text-sm"
                >
                  <dt className="text-gray-500">{label(f)}</dt>
                  <dd className="min-w-0 break-words text-gray-900 dark:text-gray-100">
                    {show(f, p[f])}
                    {c && (
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                        <span className="rounded-full bg-amber-50 px-2 py-0.5 font-medium text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
                          {t('profile.waitingHr', { v: show(f, c.newValue) })}
                        </span>
                        <button
                          type="button"
                          onClick={() => withdraw(c)}
                          className="text-gray-500 underline"
                        >
                          {t('profile.withdraw')}
                        </button>
                      </div>
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
        </Section>

        {/* job: HR only */}
        <Section title={t('profile.jobTitle')} hint={t('profile.jobHint')}>
          <Rows fields={JOB} label={label} value={(f) => show(f, p[f])} />
        </Section>

        {history.length > 0 && (
          <Section title={t('profile.historyTitle')}>
            <ul className="divide-y divide-gray-50 text-sm dark:divide-gray-800">
              {history.map((c) => (
                <li key={c.id} className="py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-gray-800 dark:text-gray-200">
                      {label(c.field)}: <b>{show(c.field, c.newValue)}</b>
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        c.status === 'APPROVED'
                          ? 'bg-green-50 text-green-700'
                          : c.status === 'REJECTED'
                          ? 'bg-red-50 text-red-700'
                          : 'bg-gray-100 text-gray-500'
                      }`}
                    >
                      {t(`profile.s.${c.status}`)}
                    </span>
                  </div>
                  {c.decisionNote && (
                    <p className="mt-1 text-xs text-gray-500">
                      {t('profile.hrNote', { note: c.decisionNote })}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </Section>
        )}
      </div>

      {asking && (
        <ChangeDialog
          profile={p}
          onClose={() => setAsking(false)}
          onSent={(d) => {
            setData(d);
            setAsking(false);
          }}
        />
      )}
    </div>
  );
}

function Section({
  title,
  hint,
  action,
  children
}: {
  title: string;
  hint?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-gray-100 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
      <div className="mb-2 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
            {title}
          </h2>
          {hint && <p className="text-xs text-gray-500">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function Rows({
  fields,
  label,
  value
}: {
  fields: readonly string[];
  label: (f: string) => string;
  value: (f: string) => string;
}) {
  return (
    <dl className="divide-y divide-gray-50 dark:divide-gray-800">
      {fields.map((f) => (
        <div
          key={f}
          className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 py-2.5 text-sm"
        >
          <dt className="text-gray-500">{label(f)}</dt>
          <dd className="min-w-0 break-words text-gray-900 dark:text-gray-100">
            {value(f)}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Ask HR to change personal details: only the fields that differ are sent. */
function ChangeDialog({
  profile,
  onClose,
  onSent
}: {
  profile: Record<string, any>;
  onClose: () => void;
  onSent: (d: MyProfileData) => void;
}) {
  const { t } = useI18n();
  const start: Record<string, string> = {};
  PERSONAL.forEach((f) => (start[f] = profile[f] ?? ''));
  const [v, setV] = useState(start);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const changed = PERSONAL.filter(
    (f) => (v[f] ?? '').trim() !== (start[f] ?? '').trim()
  );

  const send = async () => {
    if (!changed.length) return toast.error(t('profile.nothingChanged'));
    setBusy(true);
    try {
      const fields: Record<string, string> = {};
      changed.forEach((f) => (fields[f] = v[f].trim()));
      const r: any = await requestProfileChange(fields, note.trim());
      toast.success(t('profile.sent'));
      onSent(r.data.payload);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label={t('profile.requestChange')}
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl dark:bg-gray-900 sm:rounded-2xl">
        <h2 className="text-base font-semibold text-gray-900 dark:text-white">
          {t('profile.requestChange')}
        </h2>
        <p className="mb-4 text-xs text-gray-500">{t('profile.requestHint')}</p>
        <div className="space-y-3">
          {PERSONAL.map((f) => (
            <label key={f} className="block">
              <span className="mb-1 block text-xs font-medium text-gray-500">
                {t(`profile.f.${f}`)}
              </span>
              {f === 'topikLevel' ? (
                <select
                  value={v[f]}
                  onChange={(e) => setV({ ...v, [f]: e.target.value })}
                  className={input}
                >
                  <option value="">—</option>
                  {TOPIK.map((l) => (
                    <option key={l} value={l}>
                      {l.replace('LEVEL_', 'TOPIK ')}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type={
                    f === 'dateOfBirth'
                      ? 'date'
                      : f === 'email'
                      ? 'email'
                      : 'text'
                  }
                  value={v[f]}
                  maxLength={f === 'email' ? 120 : 120}
                  onChange={(e) => setV({ ...v, [f]: e.target.value })}
                  className={`${input} ${
                    changed.includes(f as any)
                      ? 'border-indigo-400 bg-indigo-50/40'
                      : ''
                  }`}
                />
              )}
            </label>
          ))}
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-gray-500">
              {t('profile.why')}
            </span>
            <input
              value={note}
              maxLength={300}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t('profile.whyPh')}
              className={input}
            />
          </label>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-gray-200 px-4 py-2 text-sm dark:border-gray-700"
          >
            {t('common.cancel')}
          </button>
          <button
            type="button"
            disabled={busy || !changed.length}
            onClick={send}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
          >
            {t('profile.sendToHr', { n: changed.length })}
          </button>
        </div>
      </div>
    </div>
  );
}
