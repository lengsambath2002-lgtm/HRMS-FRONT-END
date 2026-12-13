import ihttps from '@/lib/api/ihttp';
import { getServiceWorkerPath } from '@/lib/utils';
export const getNotifications = async (
  page: number,
  size: number,
  sortDirection: string
) => {
  const tid = localStorage.getItem('tid');
  if (!tid) {
    throw new Error('No authentication token found');
  }
  const response = await ihttps.get(
    `/notification/getAllNotification?page=${page}&size=${size}&sortDirection=${sortDirection}`,
    {
      headers: {
        Authorization: `Bearer ${tid}`
      }
    }
  );
  return response;
};
//mark notification read by notification id
export const markNotificationRead = async (notificationId: string) => {
  const tid = localStorage.getItem('tid');
  if (!tid) {
    throw new Error('No authentication token found');
  }
  const response = await ihttps.put(
    `/notification/readNotification/${notificationId}`,
    {
      headers: {
        Authorization: `Bearer ${tid}`
      }
    }
  );
  return response;
};

//mark all notifications read
export const markAllNotificationsRead = async () => {
  const tid = localStorage.getItem('tid');
  if (!tid) {
    throw new Error('No authentication token found');
  }
  const response = await ihttps.put(`/notification/readAllNotification`, {
    headers: {
      Authorization: `Bearer ${tid}`
    }
  });
  return response;
};

//get my request notifications
export const getMyRequestNotifications = async (
  page: number,
  size: number,
  sortDirection: string
) => {
  const tid = localStorage.getItem('tid');
  if (!tid) {
    throw new Error('No authentication token found');
  }
  const response = await ihttps.get(
    `/notification/my_request?page=${page}&size=${size}&sortDirection=${sortDirection}`,
    {
      headers: {
        Authorization: `Bearer ${tid}`
      }
    }
  );
  return response;
};

//get department notifications
export const getDepartmentNotifications = async (
  page: number,
  size: number,
  sortDirection: string
) => {
  const tid = localStorage.getItem('tid');
  if (!tid) {
    throw new Error('No authentication token found');
  }
  const response = await ihttps.get(
    `/notification/get/notification/department?page=${page}&size=${size}&sortDirection=${sortDirection}`,
    {
      headers: {
        Authorization: `Bearer ${tid}`
      }
    }
  );
  return response;
};

//get notification by ID
export const getNotificationById = async (notificationId: string) => {
  const tid = localStorage.getItem('tid');
  if (!tid) {
    throw new Error('No authentication token found');
  }
  const response = await ihttps.get(
    `/notification/get/notification/${notificationId}`,
    {
      headers: {
        Authorization: `Bearer ${tid}`
      }
    }
  );
  return response;
};

export const initializeWebPushSubscription = async () => {
  const tid = localStorage.getItem('tid');
  if (!tid) throw new Error('Not logged in');

  // Fail fast if permission already denied (no prompt will be shown)
  if (
    typeof Notification !== 'undefined' &&
    Notification.permission === 'denied'
  ) {
    throw new Error(
      'Notifications are blocked. Please enable them in browser settings.'
    );
  }

  try {
    const { data } = await ihttps.get('/notification/web-push/public-key');

    let publicKey: string;
    if (typeof data === 'string') {
      publicKey = data;
    } else if (typeof data === 'object' && data.payload?.publicKey) {
      publicKey = data.payload.publicKey;
    } else {
      throw new Error('Invalid public key from backend');
    }

    publicKey = publicKey.replace(/['"]/g, '').trim();

    if (!publicKey) throw new Error('Empty public key');

    // 2️⃣ Register Service Worker
    const sw = await navigator.serviceWorker.register(getServiceWorkerPath());

    // 3️⃣ Request notification permission (only prompts if 'default')
    const permission = await Notification.requestPermission();
    if (permission !== 'granted')
      throw new Error(
        'Notification permission denied. Enable notifications in your browser to subscribe.'
      );

    // 4️⃣ Subscribe to push
    const subscription = await sw.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey) as any
    });

    // 5️⃣ subscription to backend
    const subscriptionPayload = {
      endpoint: subscription.endpoint,
      keys: {
        p256dh: subscription.getKey('p256dh')
          ? btoa(
              String.fromCharCode(
                ...new Uint8Array(subscription.getKey('p256dh')!)
              )
            )
          : '',
        auth: subscription.getKey('auth')
          ? btoa(
              String.fromCharCode(
                ...new Uint8Array(subscription.getKey('auth')!)
              )
            )
          : ''
      }
    };
    await ihttps.post('/notification/web-push/subscribe', subscriptionPayload, {
      headers: {
        Authorization: `Bearer ${tid}`,
        'Content-Type': 'application/json'
      }
    });
    return subscriptionPayload;
  } catch (err: any) {
    console.error('[WebPush] Subscription failed:', err);
    throw err;
  }
};

export const unsubscribeFromWebPush = async () => {
  try {
    const sw = await navigator.serviceWorker.ready;
    const sub = await sw.pushManager.getSubscription();
    if (!sub) {
      return;
    }

    await ihttps.delete('/notification/web-push/unsubscribe', {
      params: { endpoint: sub.endpoint }
    });
    await sub.unsubscribe();
  } catch (err) {
    console.error('[WebPush] Unsubscribe failed:', err);
  }
};

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  if (!base64String) throw new Error('Public key is empty');

  // Remove quotes and whitespace
  base64String = base64String.replace(/['"]/g, '').trim();

  // Add padding if missing
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');

  // Decode
  const rawData = atob(base64);
  return Uint8Array.from([...rawData].map((c) => c.charCodeAt(0)));
}

export async function sendWebPushNotification(payload: any) {
  try {
    const response = await ihttps.post('/notification/web-push/send', {
      title: payload.title,
      body: payload.body,
      icon: payload.icon,
      badge: payload.badge,
      image: payload.image,
      url: payload.url,
      userIds: payload.userIds
    });
    return response.data;
  } catch (err) {
    console.error('[WebPush] Send notification failed:', err);
    throw err;
  }
}
