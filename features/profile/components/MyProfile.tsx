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
import PageShell from '@/components/layout/PageShell';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { statusTone } from '@/lib/ui/status';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { NativeSelect } from '@/components/ui/select';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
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
      <PageShell width="form">
        <DetailSkeleton lines={8} />
      </PageShell>
    );

  const history = (data?.changes ?? [])
    .filter((c) => c.status !== 'PENDING')
    .slice(0, 10);

  return (
    <PageShell width="form">
      <PageHeader
        icon={
          <Profile size={20} color="currentColor" variant="Bold" aria-hidden />
        }
        title={t('profile.title')}
        subtitle={t('profile.subtitle')}
      />

      {/* who */}
      <Card className="flex items-center gap-4 p-4 sm:p-5">
        <div className="relative shrink-0">
          {p.profilePhoto ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={p.profilePhoto}
              alt=""
              className="h-20 w-20 rounded-full object-cover"
            />
          ) : (
            <div
              aria-hidden
              className="flex h-20 w-20 items-center justify-center rounded-full bg-primary-soft text-2xl font-semibold text-primary-text"
            >
              {(p.fullName || p.name || '?').slice(0, 1)}
            </div>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
            aria-label={t('profile.changePhoto')}
            className="absolute -bottom-1 -right-1 flex h-10 w-10 items-center justify-center rounded-full bg-primary text-primary-foreground ring-2 ring-background transition-colors duration-150 hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:opacity-50"
          >
            <Camera size={18} color="currentColor" aria-hidden />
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
          <h2 className="break-words text-lg font-semibold text-foreground">
            {p.fullName || p.name}
          </h2>
          <p className="break-words text-sm text-secondary-fg">
            {[p.position, p.department].filter(Boolean).join(' · ')}
          </p>
          <p className="truncate text-xs text-muted-foreground">{p.loginId}</p>
        </div>
      </Card>

      {/* contact: self-service */}
      <Section
        title={t('profile.contactTitle')}
        hint={t('profile.contactHint')}
        action={
          !editContact && (
            <Button
              variant="ghost"
              size="sm"
              onClick={startContact}
              className="shrink-0 text-primary-text"
            >
              <Edit2 size={16} color="currentColor" aria-hidden />
              {t('common.edit')}
            </Button>
          )
        }
      >
        {editContact ? (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!busy) saveContact();
            }}
          >
            {CONTACT.map((f) => (
              <FormField key={f} label={label(f)}>
                {f === 'address' ? (
                  <Textarea
                    value={contact[f]}
                    maxLength={300}
                    rows={3}
                    onChange={(e) =>
                      setContact({ ...contact, [f]: e.target.value })
                    }
                  />
                ) : (
                  <Input
                    value={contact[f]}
                    type={f.toLowerCase().includes('phone') ? 'tel' : 'text'}
                    inputMode={
                      f.toLowerCase().includes('phone') ? 'tel' : undefined
                    }
                    autoComplete={f === 'phone' ? 'tel' : undefined}
                    maxLength={f.toLowerCase().includes('phone') ? 40 : 120}
                    onChange={(e) =>
                      setContact({ ...contact, [f]: e.target.value })
                    }
                  />
                )}
              </FormField>
            ))}
            <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setEditContact(false)}
              >
                {t('common.cancel')}
              </Button>
              <Button type="submit" loading={busy}>
                {t('common.save')}
              </Button>
            </div>
          </form>
        ) : (
          <Rows fields={CONTACT} label={label} value={(f) => show(f, p[f])} />
        )}
      </Section>

      {/* personal: HR confirms */}
      <Section
        title={t('profile.personalTitle')}
        hint={t('profile.personalHint')}
        action={
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setAsking(true)}
            className="shrink-0 text-primary-text"
          >
            <Edit2 size={16} color="currentColor" aria-hidden />
            {t('profile.requestChange')}
          </Button>
        }
      >
        <dl className="divide-y divide-border">
          {PERSONAL.map((f) => {
            const c = pending(f);
            return (
              <div key={f} className={ROW}>
                <dt className="text-muted-foreground">{label(f)}</dt>
                <dd className="min-w-0 break-words text-foreground">
                  {show(f, p[f])}
                  {c && (
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                      <Badge tone="warning">
                        {t('profile.waitingHr', { v: show(f, c.newValue) })}
                      </Badge>
                      <Button
                        variant="link"
                        size="sm"
                        onClick={() => withdraw(c)}
                        className="min-h-10 text-xs text-secondary-fg"
                      >
                        {t('profile.withdraw')}
                      </Button>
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
          <ul className="divide-y divide-border text-sm">
            {history.map((c) => (
              <li key={c.id} className="py-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-foreground">
                    {label(c.field)}: <b>{show(c.field, c.newValue)}</b>
                  </span>
                  <Badge tone={statusTone('request', c.status)}>
                    {t(`profile.s.${c.status}`)}
                  </Badge>
                </div>
                {c.decisionNote && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t('profile.hrNote', { note: c.decisionNote })}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </Section>
      )}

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
    </PageShell>
  );
}

/** Label / value row: stacked on phones, two columns from sm up (docs/UI_REVIEW.md §4.2). */
const ROW =
  'grid grid-cols-1 gap-0.5 py-2.5 text-sm sm:grid-cols-[minmax(7rem,2fr)_minmax(0,3fr)] sm:gap-3';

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
    <Card>
      <CardHeader>
        <div className="min-w-0 flex-1">
          <CardTitle className="text-base sm:text-base">{title}</CardTitle>
          {hint && (
            <CardDescription className="text-xs sm:text-sm">
              {hint}
            </CardDescription>
          )}
        </div>
        {action}
      </CardHeader>
      <CardContent className="pt-2 sm:pt-3">{children}</CardContent>
    </Card>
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
    <dl className="divide-y divide-border">
      {fields.map((f) => (
        <div key={f} className={ROW}>
          <dt className="text-muted-foreground">{label(f)}</dt>
          <dd className="min-w-0 break-words text-foreground">{value(f)}</dd>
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
    // Radix dialog: focus trap, Escape and backdrop close, bottom sheet on phones
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="md">
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy && changed.length) send();
          }}
        >
          <DialogHeader>
            <DialogTitle>{t('profile.requestChange')}</DialogTitle>
            <DialogDescription>{t('profile.requestHint')}</DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            {PERSONAL.map((f) => {
              const isChanged = changed.includes(f as any);
              return (
                <FormField key={f} label={t(`profile.f.${f}`)}>
                  {f === 'topikLevel' ? (
                    <NativeSelect
                      value={v[f]}
                      onChange={(e) => setV({ ...v, [f]: e.target.value })}
                      className={isChanged ? CHANGED : undefined}
                    >
                      <option value="">—</option>
                      {TOPIK.map((l) => (
                        <option key={l} value={l}>
                          {l.replace('LEVEL_', 'TOPIK ')}
                        </option>
                      ))}
                    </NativeSelect>
                  ) : (
                    <Input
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
                      className={isChanged ? CHANGED : undefined}
                    />
                  )}
                </FormField>
              );
            })}
            <FormField label={t('profile.why')}>
              <Input
                value={note}
                maxLength={300}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t('profile.whyPh')}
              />
            </FormField>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" loading={busy} disabled={!changed.length}>
              {t('profile.sendToHr', { n: changed.length })}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** A field whose value differs from the saved one (it will be sent to HR). */
const CHANGED = 'border-primary bg-primary-soft';
