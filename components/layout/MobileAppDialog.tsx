'use client';
import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  listPublicAppVersion,
  type ListPublicAppVersionResponse
} from '@/backend/kosignstore';

/**
 * "Download the app": Android and iOS links with QR codes. Used by the top bar and by the sign-in
 * pages (AuthShell), which have no top bar. The versions load the first time it opens.
 */
export default function MobileAppDialog({
  open,
  onOpenChange
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [appVersionData, setAppVersionData] = useState<
    ListPublicAppVersionResponse['data'] | null
  >(null);
  const [appVersionLoading, setAppVersionLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!open || loaded) return;
    setLoaded(true);
    setAppVersionLoading(true);
    listPublicAppVersion({ app_id: 19, os_type: 'web' })
      .then((res) =>
        setAppVersionData(res?.status && res?.data ? res.data : null)
      )
      .catch(() => {
        setAppVersionData(null);
        toast.error('Failed to load app versions');
      })
      .finally(() => setAppVersionLoading(false));
  }, [open, loaded]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md border bg-white p-0 dark:bg-gray-900">
        <DialogHeader className="border-b border-gray-200 px-6 py-4 dark:border-gray-700">
          <DialogTitle className="text-left text-lg font-semibold tracking-tight text-gray-900 dark:text-white">
            Download Now
          </DialogTitle>
        </DialogHeader>
        <div className="px-6 pb-6 pt-1">
          {appVersionLoading ? (
            <div className="flex min-h-[280px] items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
            </div>
          ) : appVersionData ? (
            <Tabs defaultValue="aos" className="w-full">
              <TabsList className="mb-4 grid h-10 w-full grid-cols-2 rounded-lg border border-gray-200 bg-gray-100/80 px-1 dark:border-gray-700 dark:bg-gray-800/50">
                <TabsTrigger
                  value="aos"
                  className="rounded-md px-4 py-1 text-sm font-medium transition-all data-[state=active]:bg-white data-[state=active]:font-semibold data-[state=active]:text-green-700 data-[state=active]:shadow-sm dark:data-[state=active]:bg-gray-800 dark:data-[state=active]:text-green-400"
                >
                  <span className="flex items-center gap-2">
                    <svg
                      className="h-4 w-4"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                    >
                      <path d="M6 18c0 .55.45 1 1 1h1v3.5c0 .83.67 1.5 1.5 1.5s1.5-.67 1.5-1.5V19h2v3.5c0 .83.67 1.5 1.5 1.5s1.5-.67 1.5-1.5V19h1c.55 0 1-.45 1-1V8H6v10zM3.5 8C2.67 8 2 8.67 2 9.5v7c0 .83.67 1.5 1.5 1.5S5 17.33 5 16.5v-7C5 8.67 4.33 8 3.5 8zm17 0c-.83 0-1.5.67-1.5 1.5v7c0 .83.67 1.5 1.5 1.5s1.5-.67 1.5-1.5v-7c0-.83-.67-1.5-1.5-1.5zm-4.5-5.5c0 1.38-1.12 2.5-2.5 2.5S11 3.88 11 2.5 12.12 0 13.5 0 16 1.12 16 2.5z" />
                    </svg>
                    Android
                  </span>
                </TabsTrigger>
                <TabsTrigger
                  value="ios"
                  className="rounded-md px-4 py-1 text-sm font-medium transition-all data-[state=active]:bg-white data-[state=active]:font-semibold data-[state=active]:text-gray-900 data-[state=active]:shadow-sm dark:data-[state=active]:bg-gray-800 dark:data-[state=active]:text-white"
                >
                  <span className="flex items-center gap-2">
                    <svg
                      className="h-4 w-4"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                    >
                      <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z" />
                    </svg>
                    iOS
                  </span>
                </TabsTrigger>
              </TabsList>
              <TabsContent value="aos" className="mt-0">
                {(() => {
                  const playStoreUrl =
                    process.env.NEXT_PUBLIC_PLAY_STORE_URL || '';
                  const systemEnv = process.env.SYSTEM_ENV;

                  let link = playStoreUrl;

                  // SYSTEM_ENV = 0 → use first dev build from kosignstore response
                  if (systemEnv === '0' && appVersionData?.aos?.length) {
                    const firstWithDev = appVersionData.aos.find(
                      (item) => item.develop?.file_path
                    );
                    const target =
                      firstWithDev ?? appVersionData.aos[0] ?? null;

                    if (target) {
                      link =
                        target.develop?.file_path ??
                        target.real?.file_path ??
                        playStoreUrl;
                    }
                  }

                  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(
                    link
                  )}`;

                  return (
                    <div className="flex flex-col items-center rounded-xl border border-gray-200 bg-green-50/50 py-6 dark:border-gray-700 dark:bg-green-950/20">
                      {/* eslint-disable-next-line @next/next/no-img-element -- external QR API URL */}
                      <img
                        src={qrUrl}
                        alt="Android QR Code"
                        className="mb-4 h-[180px] w-[180px] rounded-lg border border-gray-200 bg-white shadow-sm"
                      />
                      <a
                        href={link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex w-full max-w-[240px] items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-green-500 to-green-600 px-4 py-3 text-sm font-semibold text-white shadow transition hover:from-green-600 hover:to-green-700"
                      >
                        <svg
                          className="h-5 w-5"
                          viewBox="0 0 24 24"
                          fill="currentColor"
                        >
                          <path d="M6 18c0 .55.45 1 1 1h1v3.5c0 .83.67 1.5 1.5 1.5s1.5-.67 1.5-1.5V19h2v3.5c0 .83.67 1.5 1.5 1.5s1.5-.67 1.5-1.5V19h1c.55 0 1-.45 1-1V8H6v10zM3.5 8C2.67 8 2 8.67 2 9.5v7c0 .83.67 1.5 1.5 1.5S5 17.33 5 16.5v-7C5 8.67 4.33 8 3.5 8zm17 0c-.83 0-1.5.67-1.5 1.5v7c0 .83.67 1.5 1.5 1.5s1.5-.67 1.5-1.5v-7c0-.83-.67-1.5-1.5-1.5zm-4.5-5.5c0 1.38-1.12 2.5-2.5 2.5S11 3.88 11 2.5 12.12 0 13.5 0 16 1.12 16 2.5z" />
                        </svg>
                        AOS
                      </a>
                    </div>
                  );
                })()}
              </TabsContent>
              <TabsContent value="ios" className="mt-0">
                {(() => {
                  const systemEnv = process.env.SYSTEM_ENV;

                  // SYSTEM_ENV = 1 → always use App Store link
                  if (systemEnv === '1') {
                    const appStoreUrl =
                      'https://apps.apple.com/us/app/wehr-mobile/id6753329018';
                    const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(
                      appStoreUrl
                    )}`;

                    return (
                      <div className="flex flex-col items-center rounded-xl border border-gray-200 bg-gray-50/80 py-6 dark:border-gray-700 dark:bg-gray-800/50">
                        {/* eslint-disable-next-line @next/next/no-img-element -- external QR API URL */}
                        <img
                          src={qrUrl}
                          alt="iOS App Store QR Code"
                          className="mb-4 h-[180px] w-[180px] rounded-lg border border-gray-200 bg-white shadow-sm"
                        />
                        <a
                          href={appStoreUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex w-full max-w-[240px] items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-gray-700 to-gray-900 px-4 py-3 text-sm font-semibold text-white shadow transition hover:from-gray-800 hover:to-gray-950 dark:from-gray-600 dark:to-gray-800"
                        >
                          <svg
                            className="h-5 w-5"
                            viewBox="0 0 24 24"
                            fill="currentColor"
                          >
                            <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z" />
                          </svg>
                          iOS
                        </a>
                      </div>
                    );
                  }

                  // SYSTEM_ENV = 0 → use first dev build from kosignstore response
                  const firstIos = appVersionData.ios?.[0];
                  if (!firstIos) {
                    return (
                      <p className="py-8 text-center text-sm text-gray-500 dark:text-gray-400">
                        No iOS version available.
                      </p>
                    );
                  }

                  const link =
                    firstIos.develop?.file_path ?? firstIos.real?.file_path;

                  if (!link) {
                    return (
                      <p className="py-8 text-center text-sm text-gray-500 dark:text-gray-400">
                        No iOS version available.
                      </p>
                    );
                  }

                  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(
                    link
                  )}`;

                  return (
                    <div className="flex flex-col items-center rounded-xl border border-gray-200 bg-gray-50/80 py-6 dark:border-gray-700 dark:bg-gray-800/50">
                      {/* eslint-disable-next-line @next/next/no-img-element -- external QR API URL */}
                      <img
                        src={qrUrl}
                        alt="iOS QR Code"
                        className="mb-4 h-[180px] w-[180px] rounded-lg border border-gray-200 bg-white shadow-sm"
                      />
                      <a
                        href={link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex w-full max-w-[240px] items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-gray-700 to-gray-900 px-4 py-3 text-sm font-semibold text-white shadow transition hover:from-gray-800 hover:to-gray-950 dark:from-gray-600 dark:to-gray-800"
                      >
                        <svg
                          className="h-5 w-5"
                          viewBox="0 0 24 24"
                          fill="currentColor"
                        >
                          <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z" />
                        </svg>
                        iOS
                      </a>
                    </div>
                  );
                })()}
              </TabsContent>
            </Tabs>
          ) : (
            <p className="py-8 text-center text-sm text-gray-500 dark:text-gray-400">
              No app versions available.
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
