'use client';

import { useState, useEffect, useRef } from 'react';
import { format } from 'date-fns';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { API_URL } from '@/lib/api/ihttp';
import { getAnnouncementById } from '@/features/notifications/api/announcements';
import { MOCK_MODE } from '@/lib/mock';
import { mockFileSrc } from '@/lib/mock/files-data';
import {
  X,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Download,
  Maximize2
} from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { Loading, SkeletonLines } from '@/components/ui/skeletons';

/** Returns true if url is our API (requires auth); need to fetch with token to show thumbnail. */
function isApiUrl(url: string): boolean {
  if (!url || url.startsWith('data:')) return false;
  const base = (API_URL || '').replace(/\/$/, '');
  return !base ? false : url === base || url.startsWith(base + '/');
}

/** Decode filename for display (e.g. %20 -> space). */
function decodeDisplayName(name: string): string {
  try {
    return decodeURIComponent(name || '');
  } catch {
    return name || '';
  }
}

function getAuthToken(): string | null {
  return typeof localStorage !== 'undefined'
    ? localStorage.getItem('tid')
    : null;
}

interface ImageAttachmentProps {
  url: string;
  name: string;
  onPreviewClick?: () => void;
  openInNewWindow?: boolean;
}

function ImageAttachment({
  url,
  name,
  onPreviewClick,
  openInNewWindow
}: ImageAttachmentProps) {
  const [failed, setFailed] = useState(false);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const blobUrlRef = useRef<string | null>(null);
  const isApi = isApiUrl(url);
  const displayName = decodeDisplayName(name);

  useEffect(() => {
    if (!isApi || !url) return;
    let revoked = false;
    setLoading(true);
    setFailed(false);
    const token = getAuthToken();
    fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then((res) => {
        if (revoked || !res.ok) throw new Error('Fetch failed');
        return res.blob();
      })
      .then((blob) => {
        if (revoked) return;
        const objUrl = URL.createObjectURL(blob);
        blobUrlRef.current = objUrl;
        setBlobUrl(objUrl);
        setLoading(false);
      })
      .catch(() => {
        if (!revoked) {
          setFailed(true);
          setLoading(false);
        }
      });
    return () => {
      revoked = true;
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }
    };
  }, [url, isApi]);

  const imageSrc = isApi ? blobUrl : url;
  const showPlaceholder = failed || loading || (isApi && !blobUrl);
  const canPreview = !failed && (isApi ? !!blobUrl : true);
  const urlToOpen = imageSrc || url;

  if (showPlaceholder) {
    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="flex h-24 w-24 flex-col items-center justify-center gap-1 rounded-lg border border-gray-200 bg-gray-50 dark:border-gray-700 dark:bg-gray-800/50"
      >
        {loading ? (
          <Skeleton className="h-full w-full rounded-lg" />
        ) : (
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            className="text-gray-400"
          >
            <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
            <circle cx="8.5" cy="8.5" r="1.5" />
            <polyline points="21 15 16 10 5 21" />
          </svg>
        )}
        <span className="max-w-[90px] truncate px-1 text-center text-xs text-gray-500 dark:text-gray-400">
          {displayName}
        </span>
      </a>
    );
  }

  const handleClick = (e: React.MouseEvent) => {
    if (!canPreview) return;
    if (openInNewWindow && urlToOpen) {
      e.preventDefault();
      window.open(urlToOpen, '_blank', 'noopener,noreferrer');
      return;
    }
    if (onPreviewClick) {
      e.preventDefault();
      onPreviewClick();
    }
  };

  return (
    <a
      href={urlToOpen || url}
      target={openInNewWindow ? '_blank' : undefined}
      rel={openInNewWindow ? 'noopener noreferrer' : undefined}
      download={openInNewWindow ? undefined : displayName || undefined}
      onClick={canPreview ? handleClick : undefined}
      className="block overflow-hidden rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#596AF4] focus:ring-offset-2 dark:border-gray-700 dark:focus:ring-offset-gray-950"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={imageSrc || undefined}
        alt={displayName}
        className="h-24 w-24 cursor-pointer object-cover"
        onError={() => setFailed(true)}
      />
    </a>
  );
}

export interface AnnouncementDetailData {
  id: number | string;
  title: string;
  content: string;
  createdBy?: string;
  createdByLoginId?: string;
  createdAt?: string;
  updatedAt?: string;
  attachmentsFileUrl?:
    | string[]
    | Array<{ url?: string; name?: string; size?: number; type?: string }>;
  attachmentsImageUrl?: string[];
  isPinned?: boolean;
  is_pinned?: boolean;
  description?: string;
  createdDate?: string;
  created_at?: string;
  author?: {
    name?: string;
    fullName?: string;
    avatar?: string;
    profileImage?: string;
  };
}

interface AnnouncementDetailModalProps {
  id: number | string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function normalizeAttachments(
  fileUrlList: AnnouncementDetailData['attachmentsFileUrl'],
  imageUrlList: string[] | undefined
): {
  attachments: AttachmentItem[];
  imageAttachments: AttachmentItem[];
  pdfAttachments: AttachmentItem[];
  otherAttachments: AttachmentItem[];
} {
  const list = Array.isArray(fileUrlList) ? fileUrlList : [];
  const attachments: AttachmentItem[] = list.map((a) => {
    if (typeof a === 'string') {
      return {
        url: buildFileUrl(a),
        name: a.split('/').pop() || a
      };
    }
    const item = a as {
      url?: string;
      name?: string;
      size?: number;
      type?: string;
    };
    const url = item.url?.startsWith('http')
      ? item.url
      : buildFileUrl(item.url || item.name || '');
    return {
      url,
      name: item.name || url.split('/').pop() || '',
      size: item.size,
      type: item.type
    };
  });

  const imageFromApi: AttachmentItem[] = (imageUrlList || []).map((url) => ({
    url: buildFileUrl(url),
    name: url.split('/').pop() || url
  }));
  const imageAttachments =
    imageFromApi.length > 0
      ? imageFromApi
      : attachments.filter((a) => isImageFile(a.name || ''));
  const pdfAttachments = attachments.filter((a) => isPdfFile(a.name || ''));
  const otherAttachments = attachments.filter(
    (a) => !isImageFile(a.name || '') && !isPdfFile(a.name || '')
  );

  return { attachments, imageAttachments, pdfAttachments, otherAttachments };
}

const CONTENT_PREVIEW_LENGTH = 300;
const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp'];

function PinnedIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden
    >
      <path d="M16 12V4h1V2H7v2h1v8l-2 2v2h5.2v6h1.6v-6H18v-2l-2-2z" />
    </svg>
  );
}

function buildFileUrl(path: string): string {
  if (/^(data|blob):/.test(path)) return path;
  // demo mode: attachments live in the browser (lib/mock/files-data.ts)
  if (MOCK_MODE) return mockFileSrc(path) ?? path;
  if (path.startsWith('http')) return path;
  const baseUrl = (API_URL || '').replace(/\/$/, '');
  return `${baseUrl}/${path.replace(/^\//, '')}`;
}

function isImageFile(path: string): boolean {
  const ext = path.split('.').pop()?.toLowerCase() || '';
  return IMAGE_EXTENSIONS.includes(ext);
}

function isPdfFile(path: string): boolean {
  return path.toLowerCase().endsWith('.pdf');
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function triggerDownload(url: string, filename: string) {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener noreferrer';
  a.click();
}

interface AttachmentItem {
  url: string;
  name: string;
  size?: number;
  type?: string;
}

interface ImageViewerOverlayProps {
  currentIndex: number;
  total: number;
  imageUrl: string;
  imageName: string;
  zoom: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
  onDownload: () => void;
  onSaveAll?: () => void;
  fullscreen: boolean;
  onFullscreenToggle: () => void;
}

function ImageViewerOverlay({
  currentIndex,
  total,
  imageUrl,
  imageName,
  zoom,
  onZoomIn,
  onZoomOut,
  onPrev,
  onNext,
  onClose,
  onDownload,
  onSaveAll,
  fullscreen,
  onFullscreenToggle
}: ImageViewerOverlayProps) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const blobUrlRef = useRef<string | null>(null);
  const [dimensions, setDimensions] = useState<{ w: number; h: number } | null>(
    null
  );
  const isApi = isApiUrl(imageUrl);

  useEffect(() => {
    if (!isApi || !imageUrl) {
      setBlobUrl(null);
      return;
    }
    let revoked = false;
    const token = getAuthToken();
    setBlobUrl(null);
    fetch(imageUrl, {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    })
      .then((res) => (revoked || !res.ok ? null : res.blob()))
      .then((blob) => {
        if (revoked || !blob) return;
        const objUrl = URL.createObjectURL(blob);
        blobUrlRef.current = objUrl;
        setBlobUrl(objUrl);
      });
    return () => {
      revoked = true;
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }
    };
  }, [imageUrl, isApi]);

  const displaySrc = isApi ? blobUrl : imageUrl;

  const handleImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    if (img.naturalWidth && img.naturalHeight) {
      setDimensions({ w: img.naturalWidth, h: img.naturalHeight });
    }
  };

  useEffect(() => {
    setDimensions(null);
  }, [imageUrl]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') onPrev();
      if (e.key === 'ArrowRight') onNext();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, onPrev, onNext]);

  return (
    <div
      className={`fixed inset-0 z-[100] flex flex-col bg-black/95 text-white ${
        fullscreen ? 'p-0' : ''
      }`}
      role="dialog"
      aria-modal="true"
      aria-label="Image viewer"
    >
      {/* Top bar: filename, dimensions, Save, Save all, Close */}
      {!fullscreen && (
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-white/20 px-4 py-3">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <p
              className="min-w-0 truncate text-sm font-semibold text-white"
              title={decodeDisplayName(imageName)}
            >
              {decodeDisplayName(imageName)}
            </p>
            {dimensions && (
              <span className="shrink-0 text-xs text-white/70">
                {dimensions.w} × {dimensions.h}
              </span>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={onDownload}
              className="flex items-center gap-2 rounded-lg bg-white/10 px-3 py-2 text-sm font-medium hover:bg-white/20"
            >
              <Download className="h-4 w-4" />
              Save
            </button>
            {total > 1 && onSaveAll && (
              <button
                type="button"
                onClick={onSaveAll}
                className="flex items-center gap-2 rounded-lg bg-white/10 px-3 py-2 text-sm font-medium hover:bg-white/20"
              >
                Save all
              </button>
            )}
            <button
              type="button"
              onClick={onFullscreenToggle}
              className="rounded-lg bg-white/10 p-2 hover:bg-white/20"
              aria-label="Toggle fullscreen"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-white/10 p-2 hover:bg-white/20"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}

      {/* Image area with prev/next on sides */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden p-4">
        <button
          type="button"
          onClick={onPrev}
          className="absolute left-2 top-1/2 z-10 -translate-y-1/2 rounded-full bg-white/20 p-2 hover:bg-white/30"
          aria-label="Previous image"
        >
          <ChevronLeft className="h-8 w-8" />
        </button>
        <div className="flex h-full max-h-full w-full items-center justify-center overflow-auto">
          {displaySrc ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={displaySrc}
              alt={imageName}
              className="max-h-full max-w-full select-none object-contain transition-transform"
              style={{ transform: `scale(${zoom})` }}
              draggable={false}
              onLoad={handleImageLoad}
            />
          ) : isApi ? (
            <Skeleton className="h-[60vh] w-[min(80vw,48rem)] rounded-lg bg-white/10" />
          ) : null}
        </div>
        <button
          type="button"
          onClick={onNext}
          className="absolute right-2 top-1/2 z-10 -translate-y-1/2 rounded-full bg-white/20 p-2 hover:bg-white/30"
          aria-label="Next image"
        >
          <ChevronRight className="h-8 w-8" />
        </button>
      </div>

      {/* Bottom bar: 1/3, zoom */}
      {!fullscreen && (
        <div className="flex shrink-0 items-center justify-center gap-6 border-t border-white/20 px-4 py-3">
          <span className="text-sm font-medium text-white/90">
            {currentIndex + 1} / {total}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onZoomOut}
              className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20"
              aria-label="Zoom out"
            >
              <ZoomOut className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={onZoomIn}
              className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20"
              aria-label="Zoom in"
            >
              <ZoomIn className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AnnouncementDetailModal({
  id,
  open,
  onOpenChange
}: AnnouncementDetailModalProps) {
  const [data, setData] = useState<AnnouncementDetailData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showMore, setShowMore] = useState(false);
  const [viewerImageIndex, setViewerImageIndex] = useState<number | null>(null);
  const [viewerZoom, setViewerZoom] = useState(1);
  const [viewerFullscreen, setViewerFullscreen] = useState(false);

  useEffect(() => {
    if (!open || id == null || id === '') {
      setData(null);
      setError(null);
      setShowMore(false);
      setViewerImageIndex(null);
      setViewerZoom(1);
      setViewerFullscreen(false);
      return;
    }

    const fetchDetail = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const response = await getAnnouncementById(Number(id));
        const payload = response?.data?.payload ?? response?.data;
        setData(payload || null);
      } catch (err: any) {
        setError(err?.message || 'Failed to load announcement');
        setData(null);
      } finally {
        setIsLoading(false);
      }
    };

    fetchDetail();
  }, [open, id]);

  const rawDate = data?.createdAt ?? data?.createdDate ?? data?.created_at;
  const displayDate = rawDate
    ? format(new Date(rawDate), 'dd/MM/yyyy HH:mm')
    : '—';
  const authorName =
    data?.createdBy ?? data?.author?.name ?? data?.author?.fullName ?? '—';
  const authorAvatarRaw =
    data?.createdByLoginId ??
    data?.author?.avatar ??
    data?.author?.profileImage;
  const authorAvatar =
    authorAvatarRaw &&
    (authorAvatarRaw.startsWith('http') || authorAvatarRaw.startsWith('/'))
      ? authorAvatarRaw
      : undefined;

  const { imageAttachments, pdfAttachments, otherAttachments } =
    normalizeAttachments(data?.attachmentsFileUrl, data?.attachmentsImageUrl);

  const content = data?.content ?? data?.description ?? '';
  const needsMore = content.length > CONTENT_PREVIEW_LENGTH;
  const displayContent = showMore
    ? content
    : needsMore
    ? content.slice(0, CONTENT_PREVIEW_LENGTH) + '...'
    : content;

  const isPinned =
    data?.isPinned === true ||
    String(data?.isPinned) === 'true' ||
    data?.is_pinned === true ||
    String(data?.is_pinned) === 'true';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="custom-scroll max-h-[90vh] max-w-2xl overflow-y-auto rounded-2xl border-gray-200/80 bg-white p-0 shadow-xl dark:border-gray-800 dark:bg-gray-950">
        <DialogHeader className="sr-only">
          <DialogTitle>Announcement detail</DialogTitle>
        </DialogHeader>

        {isLoading ? (
          // same layout as the loaded post: author row, title, text
          <Loading className="px-6 pb-4 pt-3">
            <div className="flex items-center gap-3 border-b border-gray-100 pb-4 dark:border-gray-800">
              <Skeleton className="h-9 w-9 shrink-0 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-3 w-24" />
              </div>
            </div>
            <Skeleton className="mt-4 h-6 w-2/3" />
            <SkeletonLines lines={4} className="mt-4" />
          </Loading>
        ) : error ? (
          <div className="px-8 py-12">
            <p className="text-center text-sm text-red-500 dark:text-red-400">
              {error}
            </p>
          </div>
        ) : data ? (
          <div className="px-6 pb-4 pt-3">
            {/* Header: date first, then author & pinned */}
            <div className="flex items-start justify-between gap-4 border-b border-gray-100 pb-4 dark:border-gray-800">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <Avatar className="h-9 w-9 shrink-0 border border-gray-200 dark:border-gray-700">
                  {authorAvatar && (
                    <AvatarImage src={authorAvatar} alt={authorName} />
                  )}
                  <AvatarFallback className="bg-gray-100 text-xs font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-400">
                    {authorName && authorName !== '—'
                      ? String(authorName).slice(0, 2).toUpperCase()
                      : '—'}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  {authorName !== '—' && (
                    <p className="truncate text-sm font-semibold text-gray-700 dark:text-gray-300">
                      {authorName}
                    </p>
                  )}
                  <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
                    {displayDate}
                  </p>
                </div>
              </div>
              {isPinned && (
                <span
                  className="shrink-0 px-5 text-blue-500"
                  title="Pinned"
                  aria-label="Pinned"
                >
                  <PinnedIcon />
                </span>
              )}
            </div>

            {/* Title */}
            <h2 className="mt-4 text-xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
              {data.title}
            </h2>

            {/* Content */}
            <div className="mt-3 text-[15px] leading-relaxed text-gray-700 dark:text-gray-300">
              <p className="whitespace-pre-wrap">{displayContent}</p>
              {needsMore && (
                <button
                  type="button"
                  onClick={() => setShowMore(!showMore)}
                  className="mt-3 font-medium text-[#596AF4] hover:underline focus:outline-none focus:ring-0 dark:text-[#7B8CF7]"
                >
                  {showMore ? 'Show less' : 'More'}
                </button>
              )}
            </div>

            {/* Image thumbnails */}
            {imageAttachments.length > 0 && (
              <div className="mt-5 flex flex-wrap gap-3">
                {imageAttachments.map((att, i) => (
                  <ImageAttachment
                    key={i}
                    url={att.url}
                    name={att.name || 'Image'}
                    openInNewWindow
                  />
                ))}
              </div>
            )}

            {/* PDF and other files */}
            {pdfAttachments.length > 0 && (
              <div className="mt-5 space-y-2">
                {pdfAttachments.map((att, i) => (
                  <a
                    key={i}
                    href={att.url}
                    download={decodeDisplayName(att.name || '') || undefined}
                    className="flex items-center gap-3 rounded-xl border border-gray-200 p-3 transition-colors hover:bg-gray-50 dark:border-gray-700 dark:hover:bg-gray-800/50"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded bg-red-100 dark:bg-red-900/30">
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="20"
                        height="20"
                        viewBox="0 0 24 24"
                        fill="#dc2626"
                      >
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6zm-1 2 5 5h-5V4zM8.5 13H7v-1h1.5v1zm2 0h-1v-1h1v1zm2 0h-1v-1h1v1zm-4 2H7v-1h1.5v1zm2 0h-1v-1h1v1zm2 0h-1v-1h1v1zm4-2h-1v-1h1v1zm0 2h-1v-1h1v1z" />
                      </svg>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-gray-800 dark:text-gray-100">
                        {decodeDisplayName(att.name || '')}
                      </p>
                      {att.size != null && (
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          {typeof att.size === 'number'
                            ? formatFileSize(att.size as number)
                            : String(att.size)}
                        </p>
                      )}
                    </div>
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      className="shrink-0 text-gray-500"
                    >
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                      <polyline points="7 10 12 15 17 10" />
                      <line x1="12" y1="15" x2="12" y2="3" />
                    </svg>
                  </a>
                ))}
              </div>
            )}

            {/* Other attachments (not image/pdf) */}
            {otherAttachments.length > 0 && (
              <div className="mt-5 space-y-2">
                {otherAttachments.map((att, i) => (
                  <a
                    key={i}
                    href={att.url}
                    download={decodeDisplayName(att.name || '') || undefined}
                    className="flex items-center gap-2 text-sm text-[#596AF4] underline hover:text-[#4956d4] dark:text-[#7B8CF7] dark:hover:text-[#8b9af8]"
                  >
                    {decodeDisplayName(att.name || '')}
                  </a>
                ))}
              </div>
            )}
          </div>
        ) : null}

        {/* Full-screen image viewer overlay */}
        {viewerImageIndex !== null && imageAttachments[viewerImageIndex] && (
          <ImageViewerOverlay
            currentIndex={viewerImageIndex}
            total={imageAttachments.length}
            imageUrl={imageAttachments[viewerImageIndex].url}
            imageName={imageAttachments[viewerImageIndex].name || 'Image'}
            zoom={viewerZoom}
            onZoomIn={() => setViewerZoom((z) => Math.min(z + 0.25, 3))}
            onZoomOut={() => setViewerZoom((z) => Math.max(z - 0.25, 0.5))}
            onPrev={() => {
              setViewerImageIndex((i) =>
                i == null || i <= 0 ? imageAttachments.length - 1 : i - 1
              );
              setViewerZoom(1);
            }}
            onNext={() => {
              setViewerImageIndex((i) =>
                i == null || i >= imageAttachments.length - 1 ? 0 : i + 1
              );
              setViewerZoom(1);
            }}
            onClose={() => {
              setViewerImageIndex(null);
              setViewerZoom(1);
              setViewerFullscreen(false);
            }}
            onDownload={() => {
              const att =
                viewerImageIndex != null
                  ? imageAttachments[viewerImageIndex]
                  : undefined;
              if (att?.url) triggerDownload(att.url, att.name || 'image');
            }}
            onSaveAll={
              imageAttachments.length > 1
                ? () =>
                    imageAttachments.forEach((att, i) => {
                      if (att.url)
                        triggerDownload(att.url, att.name || `image-${i + 1}`);
                    })
                : undefined
            }
            fullscreen={viewerFullscreen}
            onFullscreenToggle={() => setViewerFullscreen((f) => !f)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
