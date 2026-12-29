'use client';
import { useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import {
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader
} from '@nextui-org/react';
import { ArrowDown2, CloseCircle, Refresh2, TickCircle } from 'iconsax-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import {
  MachineSyncResult,
  SyncPeriod,
  syncMachines
} from '@/features/checkin/api/checkin';
import { errorMessage } from '@/features/employees/api/management';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { Button } from '@/components/ui/button';
import { Banner } from '@/components/ui/banner';

/**
 * "Sync machines": reads the punches of every active terminal now, for the last week, the last month or
 * this year, and adds them to attendance (punches already recorded are skipped). Afterwards shows what each terminal gave and which
 * terminal IDs match nobody, so HR can fill in those employee numbers.
 */
export default function MachineSyncButton({
  onSynced
}: {
  onSynced: () => void;
}) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<MachineSyncResult | null>(null);

  const sync = async (period: SyncPeriod) => {
    setBusy(true);
    try {
      const r = (await syncMachines(period)).data?.payload;
      if (!r) return;
      setResult(r);
      onSynced();
      if (r.machines.every((m) => m.ok) && !r.unknownCount)
        toast.success(t('sync.done', { n: r.added }));
    } catch (e) {
      toast.error(errorMessage(e, t('sync.failed')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild disabled={busy}>
          <Button
            type="button"
            variant="secondary"
            disabled={busy}
            aria-busy={busy}
            title={t('sync.hint')}
          >
            <Refresh2
              size={18}
              color="currentColor"
              className={busy ? 'animate-spin' : ''}
            />
            {busy ? t('sync.running') : t('sync.button')}
            {!busy && <ArrowDown2 size={14} color="currentColor" />}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
            {t('sync.readFrom')}
          </DropdownMenuLabel>
          {(['WEEK', 'MONTH', 'YEAR'] as SyncPeriod[]).map((p) => (
            <DropdownMenuItem
              key={p}
              onSelect={() => sync(p)}
              className="flex min-h-10 flex-col items-start gap-0"
            >
              <span className="text-sm">{t(`sync.period.${p}`)}</span>
              <span className="text-xs text-muted-foreground">
                {t(`sync.periodHint.${p}`)}
              </span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <Modal
        isOpen={!!result}
        onOpenChange={(o) => !o && setResult(null)}
        size="2xl"
        placement="auto"
        scrollBehavior="inside"
      >
        <ModalContent>
          <ModalHeader className="flex flex-col gap-0.5 text-lg font-semibold text-foreground">
            {t('sync.title')}
            <span className="text-sm font-normal text-muted-foreground">
              {t('sync.summary', {
                n: result?.added ?? 0,
                from: result?.from ?? ''
              })}
            </span>
          </ModalHeader>
          <ModalBody className="gap-4 pb-2">
            <div className="overflow-x-auto rounded-2xl border border-border">
              <table className="w-full text-sm">
                <thead className="bg-canvas text-left text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-medium">
                      {t('sync.machine')}
                    </th>
                    <th className="px-3 py-2 text-right font-medium">
                      {t('sync.read')}
                    </th>
                    <th className="px-3 py-2 text-right font-medium">
                      {t('sync.added')}
                    </th>
                    <th className="px-3 py-2 text-right font-medium">
                      {t('sync.unknown')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {result?.machines.map((m) => (
                    <tr key={m.id} className="border-t border-border">
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          {m.ok ? (
                            <TickCircle
                              size={16}
                              color="currentColor"
                              variant="Bold"
                              className="shrink-0 text-success-text"
                              aria-hidden
                            />
                          ) : (
                            <CloseCircle
                              size={16}
                              color="currentColor"
                              variant="Bold"
                              className="shrink-0 text-danger-text"
                              aria-hidden
                            />
                          )}
                          <span className="font-medium">
                            {m.site ? `${m.site} · ` : ''}
                            {m.name}
                          </span>
                        </div>
                        <p className="pl-6 font-mono text-xs text-muted-foreground">
                          {m.address}
                        </p>
                        {!m.ok && (
                          <p className="pl-6 text-xs text-danger-text">
                            {m.message}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {m.ok ? m.read : '—'}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums text-success-text">
                        {m.ok ? m.added : '—'}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-warning-text">
                        {m.ok ? m.unknown : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {!!result?.unknownCount && (
              <Banner
                tone="warning"
                title={t('sync.unknownTitle', { n: result.unknownCount })}
              >
                <p className="mt-0.5 text-sm">{t('sync.unknownHint')}</p>
                <div className="mt-2 flex flex-wrap gap-1">
                  {result.unknownIds.map((id) => (
                    <code
                      key={id}
                      className="rounded-full bg-background px-2 py-0.5 text-xs text-foreground"
                    >
                      {id}
                    </code>
                  ))}
                  {result.unknownCount > result.unknownIds.length && (
                    <span className="text-xs">…</span>
                  )}
                </div>
              </Banner>
            )}
          </ModalBody>
          <ModalFooter>
            <Link
              href="/admin/snp?tab=attendance&sub=methods"
              className="mr-auto self-center rounded py-1 text-sm font-medium text-primary-text hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {t('sync.manage')}
            </Link>
            <Button onClick={() => setResult(null)}>{t('sync.close')}</Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </>
  );
}
