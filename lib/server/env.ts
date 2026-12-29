import 'server-only';

/** Server-only settings (never NEXT_PUBLIC_). Read lazily so `next build` works without them. */
function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}`);
  return v;
}

export const env = {
  /** Supabase Postgres, transaction pooler (port 6543) on Vercel. */
  get databaseUrl() {
    return required('DATABASE_URL');
  },
  /** Same value as the Spring backend's jwt.secret, so existing sessions keep working. */
  get jwtSecret() {
    return required('JWT_SECRET');
  },
  get supabaseUrl() {
    return required('SUPABASE_URL');
  },
  /** Secret (service role) key: Storage only. Never expose it to the browser. */
  get supabaseSecretKey() {
    return required('SUPABASE_SECRET_KEY');
  },
  get storageBucket() {
    return process.env.STORAGE_BUCKET || 'files';
  },
  /** The Spring server ran in this zone; Vercel runs in UTC. All "now" and "today" values use it. */
  get timeZone() {
    return process.env.APP_TIME_ZONE || 'Asia/Phnom_Penh';
  },
  get platformSessionHours() {
    return Number(process.env.PLATFORM_SESSION_HOURS || 8);
  },
  /** Comma-separated browser origins allowed to call the API (the Capacitor app, other sites). */
  get allowedOrigins() {
    return (process.env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  },
  // ---- core (lib/server/core) ----
  /** URL of the web app, used for links in emails (app.frontend-url); always ends with "/". */
  get frontendUrl() {
    const u = (process.env.APP_FRONTEND_URL || 'http://localhost:3000/').trim();
    return u === '' ? '' : u.endsWith('/') ? u : u + '/';
  },
  /** SMTP (spring.mail.*). Without SMTP_HOST no email is sent (logged and skipped). */
  get smtpHost() {
    return process.env.SMTP_HOST || '';
  },
  get smtpPort() {
    return Number(process.env.SMTP_PORT || 587);
  },
  get smtpUser() {
    return process.env.SMTP_USER || '';
  },
  get smtpPass() {
    return process.env.SMTP_PASS || '';
  },
  /** From address; defaults to SMTP_USER like JavaMail did. */
  get mailFrom() {
    return process.env.MAIL_FROM || process.env.SMTP_USER || '';
  },
  /** web.push.vapid.* */
  get webPushPublicKey() {
    return process.env.WEB_PUSH_VAPID_PUBLIC_KEY || '';
  },
  get webPushPrivateKey() {
    return process.env.WEB_PUSH_VAPID_PRIVATE_KEY || '';
  },
  get webPushSubject() {
    return process.env.WEB_PUSH_VAPID_SUBJECT || '';
  },
  /** Firebase service account JSON (the whole file's content), for FCM. Empty: FCM is off. */
  get firebaseServiceAccountJson() {
    return process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '';
  },
  /** Vercel Cron sends "Authorization: Bearer <CRON_SECRET>". */
  get cronSecret() {
    return process.env.CRON_SECRET || '';
  },
  /** app.upload.max-request-bytes: largest total of one upload call (default 50 MB). */
  get uploadMaxRequestBytes() {
    return Number(process.env.UPLOAD_MAX_REQUEST_BYTES || 52428800);
  },
  /** app.storage.legacy-files-company: company owning files stored without a company prefix. */
  get legacyFilesCompany() {
    return (process.env.STORAGE_LEGACY_FILES_COMPANY || '').trim();
  }
};
