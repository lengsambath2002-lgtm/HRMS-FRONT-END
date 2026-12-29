import 'server-only';
import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getMessaging, type Messaging } from 'firebase-admin/messaging';
import { env } from '../env';

/**
 * Port of common/config/FirebaseConfiguration: the FCM client (firebase-admin). The service account
 * comes from FIREBASE_SERVICE_ACCOUNT_JSON (the JSON file's content). Null when not configured.
 */
let app: App | null = null;

export function fcm(): Messaging | null {
  if (!env.firebaseServiceAccountJson) return null;
  if (!app) {
    const existing = getApps().find((a) => a.name === 'hrms');
    if (existing) {
      app = existing;
    } else {
      let account: Record<string, string>;
      try {
        account = JSON.parse(env.firebaseServiceAccountJson);
      } catch {
        console.error('[fcm] FIREBASE_SERVICE_ACCOUNT_JSON is not valid JSON');
        return null;
      }
      if (typeof account.private_key === 'string')
        account.private_key = account.private_key.replace(/\\n/g, '\n');
      app = initializeApp(
        { credential: cert(account as any), projectId: account.project_id },
        'hrms'
      );
    }
  }
  return getMessaging(app);
}
