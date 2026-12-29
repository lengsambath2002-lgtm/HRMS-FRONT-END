'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight2, Bookmark, Notepad2 } from 'iconsax-react';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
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
    <section className="flex h-full min-h-0 flex-col rounded-2xl border border-border bg-background p-4 text-foreground sm:p-5">
      <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
        <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
          <span
            aria-hidden
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-soft text-primary"
          >
            <Notepad2 size={18} color="currentColor" variant="Bold" />
          </span>
          {t('board.pageTitle')}
        </h2>
        <Link
          href="/board"
          className="inline-flex min-h-10 items-center gap-1 rounded-lg px-2 text-sm font-medium text-primary-text hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t('board.viewBoard')}
          <ArrowRight2 size={14} color="currentColor" aria-hidden />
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
          <EmptyState
            compact
            icon={<Notepad2 size={32} color="currentColor" />}
            title={t('board.empty')}
          />
        ) : (
          <ul className="divide-y divide-border">
            {posts.slice(0, SHOWN).map((p) => (
              <li key={p.id}>
                <Link
                  href={`/board?post=${p.id}`}
                  className="block rounded-lg px-2 py-3 transition-colors hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-white/5"
                >
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <BoardChip name={p.boardName} color={p.boardColor} />
                    {p.isPinned && (
                      <span className="inline-flex items-center gap-1 font-medium text-warning-text">
                        <Bookmark
                          size={12}
                          color="currentColor"
                          variant="Bold"
                          aria-hidden
                        />
                        {t('board.pinned')}
                      </span>
                    )}
                    {p.createdAt && (
                      <span className="ml-auto tabular-nums">
                        {formatDate(new Date(p.createdAt), lang, {
                          day: 'numeric',
                          month: 'short'
                        })}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm font-medium text-foreground">
                    {p.title}
                  </p>
                  {p.createdBy && (
                    <p className="mt-0.5 text-xs text-muted-foreground">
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
          className="mt-2 flex min-h-10 items-center justify-center rounded-lg text-sm font-medium text-secondary-fg hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-white/5"
        >
          {t('board.morePosts', { n: posts.length - SHOWN })}
        </Link>
      )}
    </section>
  );
}
