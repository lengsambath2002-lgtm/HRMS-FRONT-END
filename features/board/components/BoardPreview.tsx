'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight2, Notepad2 } from 'iconsax-react';
import { Skeleton } from '@/components/ui/skeleton';
import { getAllAnnouncementsForUser } from '@/features/notifications/api/announcements';
import BoardChip from '@/features/board/components/BoardChip';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { formatDate } from '@/lib/i18n/tableKm';

type Preload<T> = { ready: boolean; value: T | null };
type Post = {
  id: number;
  title: string;
  boardName?: string | null;
  boardColor?: string | null;
  isPinned?: boolean;
  createdBy?: string;
  createdAt?: string;
};

const SHOWN = 5;

/** The Summary page's look at the board: the latest posts (pinned first) and a link to the board. */
export default function BoardPreview({
  preload
}: {
  /** the active posts from the dashboard's GET /v1/me/home */
  preload?: Preload<Record<string, unknown>[]>;
}) {
  const { t, lang } = useI18n() as any;
  const [posts, setPosts] = useState<Post[] | null>(null);

  useEffect(() => {
    if (posts) return;
    if (preload && !preload.ready) return; // the page is still loading it
    if (Array.isArray(preload?.value)) {
      setPosts(preload!.value as unknown as Post[]);
      return;
    }
    getAllAnnouncementsForUser()
      .then((r) => setPosts((r?.data?.payload as Post[]) || []))
      .catch(() => setPosts([]));
  }, [preload, posts]);

  return (
    <section className="flex h-full min-h-0 flex-col rounded-2xl border border-gray-100 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
      <div className="flex items-center justify-between gap-2 border-b border-gray-100 pb-3 dark:border-gray-800">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-gray-800 dark:text-gray-100">
          <Notepad2 size={18} color="#596AF4" variant="Bold" />
          {t('board.pageTitle')}
        </h2>
        <Link
          href="/board"
          className="flex items-center gap-0.5 text-xs font-medium text-indigo-600 hover:underline"
        >
          {t('board.viewBoard')}
          <ArrowRight2 size={14} color="currentColor" />
        </Link>
      </div>

      <div className="custom-scroll min-h-0 flex-1 overflow-y-auto pt-2">
        {!posts ? (
          <div className="space-y-4 pt-2">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="space-y-2">
                <Skeleton className="h-3 w-16" />
                <Skeleton className="h-4 w-4/5" />
              </div>
            ))}
          </div>
        ) : posts.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
            <Notepad2 size={32} color="#9CA3AF" />
            <p className="text-sm text-gray-500">{t('board.empty')}</p>
          </div>
        ) : (
          <ul className="divide-y divide-gray-100 dark:divide-gray-800">
            {posts.slice(0, SHOWN).map((p) => (
              <li key={p.id}>
                <Link
                  href={`/board?post=${p.id}`}
                  className="block rounded-lg px-1 py-3 hover:bg-gray-50 dark:hover:bg-gray-800/60"
                >
                  <div className="flex items-center gap-2 text-[11px] text-gray-500">
                    <BoardChip name={p.boardName} color={p.boardColor} />
                    {p.isPinned && <span title={t('board.pinned')}>📌</span>}
                    {p.createdAt && (
                      <span className="ml-auto">
                        {formatDate(new Date(p.createdAt), lang, {
                          day: 'numeric',
                          month: 'short'
                        })}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm font-medium text-gray-900 dark:text-gray-100">
                    {p.title}
                  </p>
                  {p.createdBy && (
                    <p className="mt-0.5 text-xs text-gray-400">
                      {p.createdBy}
                    </p>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      {posts && posts.length > SHOWN && (
        <Link
          href="/board"
          className="mt-2 rounded-lg py-2 text-center text-xs font-medium text-gray-500 hover:bg-gray-50 dark:hover:bg-gray-800"
        >
          {t('board.morePosts', { n: posts.length - SHOWN })}
        </Link>
      )}
    </section>
  );
}
