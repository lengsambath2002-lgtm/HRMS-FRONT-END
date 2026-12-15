'use client';
import { useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import {
  Button,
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
          <button
            type="button"
            disabled={busy}
            title={t('sync.hint')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200"
          >
            <Refresh2
              size={18}
              color="currentColor"
              className={busy ? 'animate-spin' : ''}
            />
            {busy ? t('sync.running') : t('sync.button')}
            {!busy && <ArrowDown2 size={14} color="currentColor" />}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuLabel className="text-xs font-medium text-gray-500">
            {t('sync.readFrom')}
          </DropdownMenuLabel>
          {(['WEEK', 'MONTH', 'YEAR'] as SyncPeriod[]).map((p) => (
            <DropdownMenuItem
              key={p}
              onSelect={() => sync(p)}
              className="flex flex-col items-start gap-0"
            >
              <span className="text-sm">{t(`sync.period.${p}`)}</span>
              <span className="text-[11px] text-gray-400">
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
        scrollBehavior="inside"
      >
        <ModalContent>
          <ModalHeader className="flex flex-col gap-0.5">
            {t('sync.title')}
            <span className="text-xs font-normal text-gray-500">
              {t('sync.summary', {
                n: result?.added ?? 0,
                from: result?.from ?? ''
              })}
            </span>
          </ModalHeader>
          <ModalBody className="gap-4 pb-2">
            <div className="overflow-x-auto rounded-xl border border-gray-100 dark:border-gray-800">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500 dark:bg-gray-800/60">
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
                    <tr
                      key={m.id}
                      className="border-t border-gray-100 dark:border-gray-800"
                    >
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          {m.ok ? (
                            <TickCircle
                              size={16}
                              color="#059669"
                              variant="Bold"
                            />
                          ) : (
                            <CloseCircle
                              size={16}
                              color="#DC2626"
                              variant="Bold"
                            />
                          )}
                          <span className="font-medium">
                            {m.site ? `${m.site} · ` : ''}
                            {m.name}
                          </span>
                        </div>
                        <p className="pl-6 font-mono text-[11px] text-gray-400">
                          {m.address}
                        </p>
                        {!m.ok && (
                          <p className="pl-6 text-xs text-red-600">
                            {m.message}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {m.ok ? m.read : '—'}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums text-emerald-600">
                        {m.ok ? m.added : '—'}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-amber-600">
                        {m.ok ? m.unknown : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {!!result?.unknownCount && (
              <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
                <p className="font-medium">
                  {t('sync.unknownTitle', { n: result.unknownCount })}
                </p>
                <p className="mt-0.5 text-xs">{t('sync.unknownHint')}</p>
                <div className="mt-2 flex flex-wrap gap-1">
                  {result.unknownIds.map((id) => (
                    <code
                      key={id}
                      className="rounded bg-white px-1.5 py-0.5 text-xs dark:bg-gray-900"
                    >
                      {id}
                    </code>
                  ))}
                  {result.unknownCount > result.unknownIds.length && (
                    <span className="text-xs">…</span>
                  )}
                </div>
              </div>
            )}
          </ModalBody>
          <ModalFooter>
            <Link
              href="/admin/snp?tab=attendance&sub=methods"
              className="mr-auto self-center text-xs font-medium text-indigo-600 hover:underline"
            >
              {t('sync.manage')}
            </Link>
            <Button
              color="primary"
              className="bg-indigo-600"
              onPress={() => setResult(null)}
            >
              {t('sync.close')}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </>
  );
}
