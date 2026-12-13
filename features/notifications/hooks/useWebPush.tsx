'use client';

import { useEffect, useState, useCallback } from 'react';
import {
  initializeWebPushSubscription,
  unsubscribeFromWebPush
} from '@/features/notifications/api/notification';
import { getServiceWorkerPath } from '@/lib/utils';
import { isEmbeddedWebView } from '@/lib/appBridge';

type WebPushError = string | null;

export const useWebPush = () => {
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [isSupported, setIsSupported] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<WebPushError>(null);
  const [permission, setPermission] = useState<NotificationPermission | null>(
    null
  );

  // Check browser support (Edge, Chrome, Firefox, etc.)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') {
      setIsSupported(false);
      return;
    }
    // The mobile app's WebView cannot receive web push even where the APIs exist
    const supported =
      !isEmbeddedWebView() &&
      'serviceWorker' in navigator &&
      'PushManager' in window &&
      'Notification' in window;

    setIsSupported(supported);

    if (supported) {
      setPermission(Notification.permission);
    }
  }, []);

  // Check if already subscribed
  const checkSubscription = useCallback(async () => {
    if (!isSupported) return;

    try {
      // Make sure SW is registered
      // await navigator.serviceWorker.register(getServiceWorkerPath());

      const sw = await navigator.serviceWorker.ready;
      const sub = await sw.pushManager.getSubscription();

      setIsSubscribed(!!sub);
    } catch (err) {
      console.error('Check subscription error:', err);
    }
  }, [isSupported]);

  // Run check when supported
  useEffect(() => {
    if (!isSupported) return;
    checkSubscription();
  }, [isSupported, checkSubscription]);

  // Manual subscribe
  const subscribe = useCallback(async () => {
    if (!isSupported)
      throw new Error('Browser does not support push notifications');

    // If user previously denied, don't call backend – fail fast with a clear message
    if (Notification.permission === 'denied') {
      const msg =
        'Notifications are blocked. Please enable them in browser settings.';
      setError(msg);
      throw new Error(msg);
    }

    setIsLoading(true);
    setError(null);

    try {
      if (Notification.permission === 'default') {
        const result = await Notification.requestPermission();
        setPermission(result);
        if (result !== 'granted')
          throw new Error('Notification permission denied');
      }

      await initializeWebPushSubscription(); // <-- backend POST happens here
      await checkSubscription(); // <-- updates state
      // setIsSubscribed(true);
      // return true;
    } catch (err: any) {
      console.error('Subscribe error:', err);
      setError(err.message || 'Failed to subscribe');
    } finally {
      setIsLoading(false);
    }
  }, [isSupported, checkSubscription]);

  // Manual unsubscribe
  const unsubscribe = useCallback(async () => {
    if (!isSupported) {
      setError('Browser does not support push notifications');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      await unsubscribeFromWebPush();
      setIsSubscribed(false);
    } catch (err: any) {
      setError(err.message || 'Failed to unsubscribe');
    }

    setIsLoading(false);
  }, [isSupported]);

  return {
    isSubscribed,
    isSupported,
    isLoading,
    error,
    permission,
    subscribe,
    unsubscribe
  };
};
